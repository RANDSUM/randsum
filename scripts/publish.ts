#!/usr/bin/env bun

/**
 * Publish Script
 *
 * Usage:
 *   bun run publish                  # publish all non-private workspace packages
 *   bun run publish -- --dry-run     # simulate without publishing
 *   bun run publish -- --otp=123456  # provide 2FA OTP (local only)
 *   bun scripts/publish.ts --dry-run --pack-dir=DIR  # keep the tarballs in DIR (CI lints them)
 *
 * Uses `bun pm pack` to resolve workspace: protocols, then `npm publish`
 * on the tarball. In CI, auth is handled by npm Trusted Publishing (OIDC) —
 * no NPM_TOKEN — and `--provenance` (added only under GITHUB_ACTIONS) attests
 * the build to the workflow run. Local publishes omit provenance and use
 * `--otp`. Requires npm >= 11.5.1, Node >= 22.14, `id-token: write` on the job.
 *
 * Publishes workspace packages in dependency order, skips private ones.
 */

import { join, posix, resolve } from 'path'
import { $ } from 'bun'
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'

const ROOT = join(import.meta.dir, '..')

// Lets scripts/ensure-bun-publish.ts (each package's prepublishOnly guard) tell this
// sanctioned path apart from a direct `npm publish` / `bun publish` in a package directory.
process.env['RANDSUM_PUBLISH_SCRIPT'] = '1'

/**
 * Hardcoded topological publish order.
 * Packages must be published in dependency order so that downstream
 * packages can resolve their dependencies on the registry.
 */
const PUBLISH_ORDER: readonly string[] = [
  'packages/roller',
  'packages/games',
  'packages/mcp',
  // React components over roller; nothing depends on it.
  'packages/ui',
  // The Discord bot kit: roller at runtime, ui bundled in.
  'packages/discord',
  // Depends on roller only for its tests and reference adapter, so its place is free.
  'packages/notation-spec'
]

interface PublishablePackage {
  readonly name: string
  readonly version: string
  readonly dir: string
}

async function getPublishablePackages(): Promise<PublishablePackage[]> {
  const packages: PublishablePackage[] = []

  for (const relDir of PUBLISH_ORDER) {
    const pkgPath = join(ROOT, relDir, 'package.json')
    const pkgFile = Bun.file(pkgPath)
    if (!(await pkgFile.exists())) {
      continue
    }
    const pkg = (await pkgFile.json()) as { name: string; private?: boolean; version: string }
    if (!pkg.private) {
      packages.push({ name: pkg.name, version: pkg.version, dir: join(ROOT, relDir) })
    }
  }

  return packages
}

/**
 * Guard: assert a packed tarball's manifest carries no unresolved `workspace:` protocol.
 *
 * The `workspace:` protocol is a bun/pnpm dev-time reference that MUST be resolved to a real
 * semver range at pack time — `bun pm pack` does this. If a tarball ever ships `workspace:~`
 * to the registry, `npm install` of that package hard-fails with
 * `EUNSUPPORTEDPROTOCOL Unsupported URL Type "workspace:"`, making it completely uninstallable.
 * This guard makes that class of breakage impossible to publish, independent of which tool
 * packed the tarball.
 */
async function assertNoWorkspaceProtocol(tgzPath: string, name: string): Promise<void> {
  const manifestText = await $`tar -xzOf ${tgzPath} package/package.json`.text()
  const manifest = JSON.parse(manifestText) as Record<string, unknown>
  const depFields = [
    'dependencies',
    'peerDependencies',
    'optionalDependencies',
    'devDependencies'
  ] as const
  const offenders: string[] = []
  for (const field of depFields) {
    const deps = manifest[field]
    if (deps && typeof deps === 'object') {
      for (const [dep, range] of Object.entries(deps as Record<string, unknown>)) {
        if (typeof range === 'string' && range.startsWith('workspace:')) {
          offenders.push(`${field}.${dep} = ${range}`)
        }
      }
    }
  }
  if (offenders.length > 0) {
    throw new Error(
      `${name} tarball still contains unresolved workspace: protocol — this would be ` +
        `uninstallable via npm (EUNSUPPORTEDPROTOCOL). Refusing to publish.\n` +
        offenders.map(o => `    ${o}`).join('\n')
    )
  }
}

/** Every relative file path inside a manifest's `exports` or `bin` value. */
function targetsOf(value: unknown): readonly string[] {
  if (typeof value === 'string') return [value.replace(/^\.\//, '')]
  if (typeof value !== 'object' || value === null) return []
  return Object.values(value).flatMap(targetsOf)
}

/** Relative imports in the packed `dist` whose file is not in the tarball: a lost shared chunk. */
async function unresolvedImports(
  tgzPath: string,
  packed: ReadonlySet<string>
): Promise<readonly string[]> {
  const transpiler = new Bun.Transpiler({ loader: 'js' })
  const scripts = [...packed].filter(file => file.startsWith('dist/') && file.endsWith('.js'))
  const dir = mkdtempSync(join(tmpdir(), 'randsum-unpacked-'))
  try {
    await $`tar -xzf ${tgzPath} -C ${dir}`
    const found = await Promise.all(
      scripts.map(async file => {
        const source = await Bun.file(join(dir, 'package', file)).text()
        // scanImports does not parse a bin's `#!` line.
        return transpiler
          .scanImports(source.replace(/^#!.*/, ''))
          .filter(({ path }) => path.startsWith('.'))
          .map(({ path }) => posix.join(posix.dirname(file), path))
          .filter(target => !packed.has(target))
          .map(target => `${target} (imported by ${file})`)
      })
    )
    return found.flat()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/**
 * Guard: assert a packed tarball holds every file its `exports` and `bin` name, and every
 * file those import.
 *
 * A build that lost its output still packs, as a manifest, a README and a licence, and a
 * published version can never be replaced. A `*` in a target must match at least one file.
 */
async function assertTargetsPacked(tgzPath: string, name: string): Promise<void> {
  const manifest = JSON.parse(await $`tar -xzOf ${tgzPath} package/package.json`.text()) as Record<
    string,
    unknown
  >
  const files = (await $`tar -tzf ${tgzPath}`.text())
    .split('\n')
    .map(file => file.replace(/^package\//, ''))
  const packed = new Set(files)
  const missing = [...targetsOf(manifest['exports']), ...targetsOf(manifest['bin'])].filter(
    target => {
      if (!target.includes('*')) return !packed.has(target)
      const [head = '', tail = ''] = target.split('*')
      return !files.some(file => file.startsWith(head) && file.endsWith(tail))
    }
  )
  const unresolved = await unresolvedImports(tgzPath, packed)
  if (missing.length + unresolved.length > 0) {
    throw new Error(
      `${name} tarball lacks files it needs. Refusing to publish; rebuild first.\n` +
        [...missing, ...unresolved].map(target => `    ${target}`).join('\n')
    )
  }
}

/**
 * Packages whose in-repo package.json keeps `sideEffects: true` and whose published manifest
 * ships `sideEffects: false`.
 *
 * The in-repo `true` is required because bunup's self-DCE breaks the dist when it builds with
 * `false`: it strips exported consts from shared chunks, leaving entries that re-export undeclared
 * bindings (games 4.0.0 shipped a root `dist/index.js` that threw on import this way). Consumers
 * installing the published package should still be able to tree-shake narrow surfaces, so the
 * field is flipped only for the pack. See ADR-018.
 */
const FLIP_SIDE_EFFECTS: ReadonlySet<string> = new Set(['@randsum/roller', '@randsum/games'])

/**
 * Pack a package with `sideEffects: false` injected into the published manifest.
 *
 * `bun pm pack` does NOT rebuild dist or run prepublishOnly, so we flip the field only for the
 * pack and restore it immediately after — the tarball ships the already-built healthy dist with a
 * tree-shakeable manifest.
 */
async function packWithSideEffectsFalse(
  dir: string,
  name: string,
  destination: string
): Promise<string> {
  const pkgPath = join(dir, 'package.json')
  const original = await Bun.file(pkgPath).text()
  const patched = original.replace(/"sideEffects":\s*true/, '"sideEffects": false')
  if (patched === original) {
    throw new Error(
      `Expected ${name} package.json to contain "sideEffects": true to flip for publish`
    )
  }
  try {
    await Bun.write(pkgPath, patched)
    return await pack(dir, destination)
  } finally {
    await Bun.write(pkgPath, original)
  }
}

/** Pack `dir` into `destination` and return the tarball path `bun pm pack` reports. */
async function pack(dir: string, destination: string): Promise<string> {
  const tgzPath = (await $`bun pm pack --destination ${destination} --quiet`.cwd(dir).text()).trim()
  if (!tgzPath.endsWith('.tgz')) {
    throw new Error(`bun pm pack did not report a .tgz path (got: ${tgzPath})`)
  }
  return tgzPath
}

const PACK_DIR_FLAG = '--pack-dir='
const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const packDirArg = args.find(arg => arg.startsWith(PACK_DIR_FLAG))
// Everything except our own flag is forwarded to `npm publish` (--dry-run, --otp=...).
const extraArgs = args.filter(arg => !arg.startsWith(PACK_DIR_FLAG))
// --pack-dir keeps the tarballs for later inspection; otherwise they go to a temp dir
// that is removed once every package has been tried, whether or not it published.
const packDir = packDirArg
  ? resolve(packDirArg.slice(PACK_DIR_FLAG.length))
  : mkdtempSync(join(tmpdir(), 'randsum-publish-'))
mkdirSync(packDir, { recursive: true })

/**
 * Tell changesets/action which packages this run published, so it pushes a `name@version` tag
 * and creates a GitHub release for each one. The action (v2) reads NDJSON `git-tag` events from
 * the file named by CHANGESETS_OUTPUT, the format `changeset publish` itself writes. Without
 * this the action creates neither, which is why no release exists after 2025-03 (audit
 * rel-no-tags-releases). Outside the action CHANGESETS_OUTPUT is unset and this does nothing.
 */
function recordRelease(name: string, version: string): void {
  const outputPath = process.env['CHANGESETS_OUTPUT']
  if (!outputPath) {
    return
  }
  const event = { type: 'git-tag', tag: `${name}@${version}`, packageName: name }
  appendFileSync(outputPath, `${JSON.stringify(event)}\n`)
}

const packages = await getPublishablePackages()

console.log(`\nPublishing ${packages.length} packages${dryRun ? ' (dry run)' : ''}:\n`)
for (const { name } of packages) {
  console.log(`  ${name}`)
}
console.log()

const failed: string[] = []

for (const { name, version, dir } of packages) {
  console.log(`--- ${name} ---`)
  try {
    const tgzPath = FLIP_SIDE_EFFECTS.has(name)
      ? await packWithSideEffectsFalse(dir, name, packDir)
      : await pack(dir, packDir)
    console.log(`  packed ${tgzPath}`)

    // Refuse to publish a tarball that still carries an unresolved workspace: protocol —
    // it would be uninstallable via npm. See assertNoWorkspaceProtocol for the incident.
    await assertNoWorkspaceProtocol(tgzPath, name)
    await assertTargetsPacked(tgzPath, name)

    const npmArgs = ['publish', tgzPath, '--access=public']
    // Provenance requires an OIDC-capable CI; skip it for local --otp publishes.
    if (process.env['GITHUB_ACTIONS'] === 'true') {
      npmArgs.push('--provenance')
    }
    for (const arg of extraArgs) {
      npmArgs.push(arg)
    }

    const result = await $`npm ${npmArgs}`.nothrow().quiet()
    const output = result.stderr.toString()

    if (result.exitCode === 0) {
      console.log(`  ${dryRun ? 'would publish' : 'published'} ${name}`)
      if (!dryRun) {
        recordRelease(name, version)
      }
    } else if (output.includes('You cannot publish over the previously published')) {
      console.log(`  skipped ${name} (version already published)`)
    } else {
      console.error(output)
      failed.push(name)
    }
  } catch (e) {
    console.error(String(e))
    failed.push(name)
  }
  console.log()
}

if (!packDirArg) {
  rmSync(packDir, { recursive: true, force: true })
}

if (failed.length > 0) {
  console.error(`Failed to publish: ${failed.join(', ')}`)
  process.exit(1)
}

console.log(dryRun ? 'Dry run complete.' : 'All packages published successfully.')
