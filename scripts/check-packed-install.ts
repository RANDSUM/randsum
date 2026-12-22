#!/usr/bin/env bun

/**
 * Packed Install Check
 *
 * Usage: bun scripts/publish.ts --dry-run --pack-dir=DIR && bun scripts/check-packed-install.ts DIR
 *
 * Installs the tarballs in DIR with npm into an empty project, then loads every
 * JavaScript entry they export in Node, with `import` and with `require()`. The
 * workspace links hide what only a user would hit: a file missing from `files`, a
 * dependency declared in the wrong place, an entry only one of the two can reach.
 *
 * Exit codes: 0: every entry loads both ways; 1: one does not.
 */

import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { $ } from 'bun'

// @randsum/ui's framework entries need an optional peer this project does not install.
const NEEDS_PEER = /^@randsum\/ui\/(react|vue|native|svelte|ssr)(\/|$)/

const packDir = process.argv[2]
if (packDir === undefined) {
  console.error('Usage: bun scripts/check-packed-install.ts <dir of .tgz files>')
  process.exit(1)
}

interface Manifest {
  readonly name: string
  readonly exports: Readonly<Record<string, unknown>>
}

/**
 * The JavaScript entries, as import specifiers. Any object-valued export counts,
 * whatever its conditions, so one only `import` can reach fails here. The string
 * ones are source and data files (.astro, .json, .md).
 */
function specifiers({ name, exports }: Manifest): readonly string[] {
  return Object.entries(exports)
    .filter(([, entry]) => typeof entry === 'object' && entry !== null)
    .map(([subpath]) => name + subpath.slice(1))
    .filter(specifier => !NEEDS_PEER.test(specifier))
}

const tarballs = readdirSync(packDir)
  .filter(file => file.endsWith('.tgz'))
  .map(file => resolve(packDir, file))
const project = mkdtempSync(join(tmpdir(), 'randsum-packed-'))

try {
  writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'packed', private: true }))
  await $`npm install --no-audit --no-fund --ignore-scripts ${tarballs}`.cwd(project).quiet()

  const scope = join(project, 'node_modules', '@randsum')
  const entries = readdirSync(scope).flatMap(dir => {
    const manifest = JSON.parse(readFileSync(join(scope, dir, 'package.json'), 'utf8')) as Manifest
    const found = specifiers(manifest)
    if (found.length === 0) throw new Error(`${manifest.name} exports no JavaScript entry`)
    return found
  })
  writeFileSync(
    join(project, 'load.cjs'),
    `const entries = ${JSON.stringify(entries)}
;(async () => {
  const failed = []
  for (const entry of entries) {
    for (const [how, load] of [['import', () => import(entry)], ['require', () => require(entry)]]) {
      try { await load() } catch (error) { failed.push(how + ' ' + entry + ': ' + error.message) }
    }
  }
  if (failed.length > 0) { console.error(failed.join('\\n')); process.exit(1) }
})()`
  )
  const loaded = await $`node load.cjs`.cwd(project).nothrow().quiet()
  if (loaded.exitCode !== 0) {
    console.error(`Packed packages do not load in Node:\n${loaded.stderr.toString()}`)
    process.exit(1)
  }
  console.log(`${entries.length} packed entries load in Node with import and require().`)
} finally {
  rmSync(project, { recursive: true, force: true })
}
