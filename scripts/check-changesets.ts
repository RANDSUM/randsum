#!/usr/bin/env bun

/**
 * Changeset Guard: published packages share their major and minor version
 *
 * Usage: bun run check:changesets
 *
 * Every RANDSUM npm package shares its major and minor version; only the patch
 * differs (Jrvs, Dec 26 2026). Roller, games, mcp and discord are published
 * from here, in one `linked` group in `.changeset/config.json`, and
 * scripts/lockstep-minor.ts (run by `version:packages`) raises all four when
 * any pending changeset carries a minor or a major. @randsum/ui follows from
 * RANDSUM/ui.
 *
 * @randsum/mcp bundles @randsum/roller and @randsum/games into its own dist
 * (workspace devDependencies + bunup `noExternal`), and Changesets never
 * releases a package because a devDependency changed, so a roller release once
 * left mcp on npm shipping the old engine (audit rel-mcp-never-bumped). So a
 * pending changeset that releases roller or games must release mcp too.
 *
 * This checks: exactly one `linked` group holding every published package and
 * nothing else, no `fixed` groups, every published package on one major and
 * minor, mcp named wherever roller or games is, and no pending changeset
 * naming a package that is not published from here. It reads the files
 * directly rather than `changeset status`, which also diffs against the base
 * branch and so needs full git history the CI checkout does not have.
 *
 * Exit codes: 0 — the rules hold; 1 — they do not.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const CHANGESET_DIR = join(ROOT, '.changeset')

interface Published {
  readonly name: string
  readonly version: string
}

/** The non-private packages under packages/: the ones released to npm from here. */
function publishedManifests(): readonly Published[] {
  const dir = join(ROOT, 'packages')
  return readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .flatMap(entry => {
      const manifest: unknown = JSON.parse(
        readFileSync(join(dir, entry.name, 'package.json'), 'utf8')
      )
      if (typeof manifest !== 'object' || manifest === null) return []
      const {
        name,
        version,
        private: hidden
      } = manifest as { name?: unknown; version?: unknown; private?: unknown }
      return typeof name === 'string' && typeof version === 'string' && hidden !== true
        ? [{ name, version }]
        : []
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** Packages a changeset file releases, i.e. its frontmatter entries other than `none`. */
function releasedPackages(source: string): readonly string[] {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? ''
  return frontmatter.split(/\r?\n/).flatMap(line => {
    const entry = /^\s*['"]?([^'":\s]+)['"]?\s*:\s*(major|minor|patch)\s*$/.exec(line)
    return entry?.[1] ? [entry[1]] : []
  })
}

const manifests = publishedManifests()
const published = manifests.map(manifest => manifest.name)
const config = JSON.parse(readFileSync(join(CHANGESET_DIR, 'config.json'), 'utf8')) as {
  readonly fixed?: readonly (readonly string[])[]
  readonly linked?: readonly (readonly string[])[]
}
const fixed = config.fixed ?? []
const linked = config.linked ?? []

const problems: string[] = []
const [group] = linked
if (linked.length !== 1 || group === undefined) {
  problems.push(
    `.changeset/config.json needs exactly one \`linked\` group, holding ${published.join(', ')}; it has ${linked.length}.`
  )
} else if ([...group].sort().join() !== published.join()) {
  problems.push(
    `.changeset/config.json's \`linked\` group is ${JSON.stringify(group)}; it must hold every published package, ${published.join(', ')}, and nothing else.`
  )
}
if (fixed.length > 0) {
  problems.push(
    '.changeset/config.json has `fixed` groups; packages share only major and minor, so they are `linked`.'
  )
}
const pairs = new Set(manifests.map(({ version }) => version.split('.').slice(0, 2).join('.')))
if (pairs.size > 1) {
  problems.push(
    `Published packages must share their major and minor version: ${manifests.map(({ name, version }) => `${name} ${version}`).join(', ')}.`
  )
}

const pending = readdirSync(CHANGESET_DIR)
  .filter(file => file.endsWith('.md') && file !== 'README.md')
  .map(file => ({ file, names: releasedPackages(readFileSync(join(CHANGESET_DIR, file), 'utf8')) }))
const released = new Set(pending.flatMap(({ names }) => names))
for (const { file, names } of pending) {
  const engine = names.filter(name => name === '@randsum/roller' || name === '@randsum/games')
  if (engine.length > 0 && !names.includes('@randsum/mcp')) {
    problems.push(
      `.changeset/${file} releases ${engine.join(' and ')} but not @randsum/mcp, which bundles them.`
    )
  }
}
const strangers = [...released].filter(name => !published.includes(name))
if (strangers.length > 0) {
  problems.push(
    `Pending changesets release ${strangers.join(', ')}, which this repo does not publish.`
  )
}

if (problems.length > 0) {
  console.error(`Changeset guard failed:\n${problems.map(p => `  ${p}`).join('\n')}`)
  process.exit(1)
}

console.log(
  released.size > 0
    ? `Pending releases (${[...released].sort().join(', ')}) follow the version rules.`
    : 'No pending release; every published package shares one major and minor.'
)
