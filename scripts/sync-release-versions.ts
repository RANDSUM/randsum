// Run after `changeset version`: the Discord bot template pins the kit, games
// and roller at the versions this release publishes, so a major bump never
// leaves the template on the old major (templates/discord-bot is copied, not
// a workspace package, so changesets does not see it). SECURITY.md's supported
// versions follow too, which `bun run check:doc-claims` holds to each major.
// A SECURITY.md row for a package released from another repository, such as
// @randsum/notation-spec, is left as it is.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const TEMPLATE = join(ROOT, 'templates', 'discord-bot', 'package.json')
const PINNED = ['discord', 'games', 'roller'] as const

const manifestOf = (name: string): string => join(ROOT, 'packages', name, 'package.json')

const versionOf = (name: string): string => {
  const manifest: { version: string } = JSON.parse(readFileSync(manifestOf(name), 'utf8'))
  return manifest.version
}

const text = readFileSync(TEMPLATE, 'utf8')
const template: { dependencies: Record<string, string> } = JSON.parse(text)
const changed = PINNED.flatMap(name => {
  const key = `@randsum/${name}`
  const range = `^${versionOf(name)}`
  if (template.dependencies[key] === range) return []
  template.dependencies[key] = range
  return [`${key} ${range}`]
})

if (changed.length > 0) {
  writeFileSync(TEMPLATE, `${JSON.stringify(template, null, 2)}\n`)
  console.log(`templates/discord-bot: ${changed.join(', ')}`)
}

const SECURITY = join(ROOT, 'SECURITY.md')
const policy = readFileSync(SECURITY, 'utf8')
const updated = policy.replace(
  /^(\| `@randsum\/([\w-]+)`\s*\| )(\d+\.x)( *)/gm,
  (row, start: string, name: string, supported: string, padding: string) =>
    existsSync(manifestOf(name))
      ? start + `${versionOf(name).split('.')[0]}.x`.padEnd(supported.length + padding.length)
      : row
)

if (updated !== policy) {
  writeFileSync(SECURITY, updated)
  console.log('SECURITY.md: supported versions updated')
}
