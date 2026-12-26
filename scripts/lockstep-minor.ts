#!/usr/bin/env bun

/**
 * Lockstep minor: run before `changeset version` (root `version:packages`).
 *
 * Every RANDSUM npm package shares its major and minor version; only the patch
 * differs (Jrvs, Dec 26 2026). `.changeset/config.json` links roller, games,
 * mcp and discord, so packages released together land on one number, but a
 * linked group still releases only the packages a changeset names. So when
 * any pending changeset carries a minor or a major, this writes one more
 * changeset that raises every linked package at that level, and they all move
 * to the same `<major>.<minor>.0`. Patches stay per package.
 *
 * @randsum/ui follows from RANDSUM/ui: its `check:version` fails until it
 * matches the newest roller's major and minor.
 *
 * Exit codes: 0 — written, or nothing to do.
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const DIR = join(ROOT, '.changeset')
const OUT = join(DIR, 'lockstep-minor.md')
const LEVELS = ['patch', 'minor', 'major'] as const
type Level = (typeof LEVELS)[number]

const config: { linked: readonly (readonly string[])[] } = JSON.parse(
  readFileSync(join(DIR, 'config.json'), 'utf8')
)
const group = config.linked[0] ?? []

const levels: Level[] = readdirSync(DIR)
  .filter(file => file.endsWith('.md') && file !== 'README.md')
  .flatMap(file => {
    const frontmatter =
      /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(DIR, file), 'utf8'))?.[1] ?? ''
    return frontmatter.split(/\r?\n/).flatMap(line => {
      const level = /:\s*(major|minor|patch)\s*$/.exec(line)?.[1]
      return level === 'major' || level === 'minor' || level === 'patch' ? [level] : []
    })
  })
const highest = levels.reduce<Level | undefined>(
  (top, level) => (top === undefined || LEVELS.indexOf(level) > LEVELS.indexOf(top) ? level : top),
  undefined
)

if (highest === undefined || highest === 'patch') {
  console.log('No minor or major pending: each package keeps its own patch.')
  process.exit(0)
}

const entries = group.map(name => `'${name}': ${highest}`).join('\n')
writeFileSync(
  OUT,
  `---\n${entries}\n---\n\nReleased with the rest of RANDSUM's packages, which share their major and minor version.\n`
)
console.log(`A ${highest} is pending, so ${group.join(', ')} all move to the same ${highest}.`)
