// Run after `changeset version`: SECURITY.md's supported versions follow each
// package's major, which `bun run check:doc-claims` holds to each major. A row
// for a package released from another repository, such as
// @randsum/notation-spec or @randsum/ui, is left as it is.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')

const manifestOf = (name: string): string => join(ROOT, 'packages', name, 'package.json')

const versionOf = (name: string): string => {
  const manifest: { version: string } = JSON.parse(readFileSync(manifestOf(name), 'utf8'))
  return manifest.version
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
