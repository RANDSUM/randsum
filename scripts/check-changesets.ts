#!/usr/bin/env bun

/**
 * Changeset Guard: every published package versions in lockstep
 *
 * Usage: bun run check:changesets
 *
 * The five published packages (roller, games, mcp, ui, discord) share one
 * version number (Jrvs chose "Align all at 10.1.0", and 11.0.0 made it a rule):
 * `.changeset/config.json` puts them all in one `fixed` group, so a changeset
 * that releases any of them releases all of them at the same version.
 *
 * That also covers what this guard used to ask for by hand. @randsum/mcp
 * bundles @randsum/roller, @randsum/games and @randsum/ui into its own dist
 * (workspace devDependencies + bunup `noExternal`), and Changesets never
 * releases a package because a devDependency changed, so a roller release once
 * left mcp on npm shipping the old engine (audit rel-mcp-never-bumped). In the
 * fixed group mcp is released with every engine release, on the same version.
 *
 * So this checks the config, not each changeset: exactly one `fixed` group,
 * holding every published package and nothing else, no `linked` groups, and
 * no pending changeset naming a package that is not published from here.
 * It reads the files directly rather than `changeset status`, which also diffs
 * against the base branch and so needs full git history the CI checkout does
 * not have.
 *
 * Exit codes: 0 — lockstep holds; 1 — it does not.
 */

import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const CHANGESET_DIR = join(ROOT, '.changeset')

/** The non-private packages under packages/: the ones released to npm from here. */
function publishedPackages(): readonly string[] {
  const dir = join(ROOT, 'packages')
  return readdirSync(dir, { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .flatMap(entry => {
      const manifest: unknown = JSON.parse(
        readFileSync(join(dir, entry.name, 'package.json'), 'utf8')
      )
      if (typeof manifest !== 'object' || manifest === null) return []
      const { name, private: hidden } = manifest as { name?: unknown; private?: unknown }
      return typeof name === 'string' && hidden !== true ? [name] : []
    })
    .sort()
}

/** Packages a changeset file releases, i.e. its frontmatter entries other than `none`. */
function releasedPackages(source: string): readonly string[] {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? ''
  return frontmatter.split(/\r?\n/).flatMap(line => {
    const entry = /^\s*['"]?([^'":\s]+)['"]?\s*:\s*(major|minor|patch)\s*$/.exec(line)
    return entry?.[1] ? [entry[1]] : []
  })
}

const published = publishedPackages()
const config = JSON.parse(readFileSync(join(CHANGESET_DIR, 'config.json'), 'utf8')) as {
  readonly fixed?: readonly (readonly string[])[]
  readonly linked?: readonly (readonly string[])[]
}
const fixed = config.fixed ?? []
const linked = config.linked ?? []

const problems: string[] = []
const [group] = fixed
if (fixed.length !== 1 || group === undefined) {
  problems.push(
    `.changeset/config.json needs exactly one \`fixed\` group, holding ${published.join(', ')}; it has ${fixed.length}.`
  )
} else if ([...group].sort().join() !== published.join()) {
  problems.push(
    `.changeset/config.json's \`fixed\` group is ${JSON.stringify(group)}; it must hold every published package, ${published.join(', ')}, and nothing else.`
  )
}
if (linked.length > 0) {
  problems.push('.changeset/config.json has `linked` groups; the `fixed` group replaces them.')
}

const released = new Set(
  readdirSync(CHANGESET_DIR)
    .filter(file => file.endsWith('.md') && file !== 'README.md')
    .flatMap(file => releasedPackages(readFileSync(join(CHANGESET_DIR, file), 'utf8')))
)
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
    ? `Pending releases (${[...released].sort().join(', ')}) carry every published package in lockstep.`
    : 'No pending release; the fixed group holds every published package.'
)
