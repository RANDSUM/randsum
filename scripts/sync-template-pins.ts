// Run after `changeset version`: the Discord bot template pins the kit, games
// and roller at the versions this release publishes, so a major bump never
// leaves the template on the old major (templates/discord-bot is copied, not
// a workspace package, so changesets does not see it).
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const TEMPLATE = join(ROOT, 'templates', 'discord-bot', 'package.json')
const PINNED = ['discord', 'games', 'roller'] as const

const versionOf = (name: string): string => {
  const manifest: { version: string } = JSON.parse(
    readFileSync(join(ROOT, 'packages', name, 'package.json'), 'utf8')
  )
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
