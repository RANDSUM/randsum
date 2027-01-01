// The files notation.randsum.dev serves under /conformance/, read from the
// installed @randsum/notation-spec package, so a new spec version's vectors,
// claims and lexicon are served as soon as the package carries them.
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

/** The installed @randsum/notation-spec package's directory. */
export function notationSpecDir(): string {
  const require = createRequire(import.meta.url)
  return path.dirname(require.resolve('@randsum/notation-spec/package.json'))
}

/** Where each of the package's folders is served, by the file's name in it. */
const SERVED_AS: Readonly<Record<string, (name: string) => string>> = {
  vectors: name => name,
  claims: name => `claims-${name}`,
  lexicon: name => `lexicon-${name}`,
  schema: name => name
}

/**
 * Each served file name (`v0.15.0.json`, `claims-v0.15.0.json`,
 * `lexicon-v0.15.0.json`, `conformance.schema.json`, `dialects/caith-v1.0.0.json`) and the path of the
 * package file it is, served verbatim. Each file's `$id` is that URL.
 */
export function conformanceFiles(dir: string = notationSpecDir()): Record<string, string> {
  return Object.fromEntries([
    ...Object.entries(SERVED_AS).flatMap(([folder, servedAs]) =>
      jsonIn(path.join(dir, folder)).map(
        name => [servedAs(name), path.join(dir, folder, name)] as const
      )
    ),
    ...dialectFiles(dir)
  ])
}

function jsonIn(folder: string): string[] {
  return fs
    .readdirSync(folder)
    .filter(name => name.endsWith('.json'))
    .sort()
}

/**
 * Each dialect overlay (RDN 1.0.0 Appendix C), `dialects/<name>/v<version>.json`
 * in the package, served as `dialects/<name>-v<version>.json`, its `$id`.
 */
function dialectFiles(dir: string): (readonly [string, string])[] {
  const root = path.join(dir, 'dialects')
  if (!fs.existsSync(root)) return []
  return fs
    .readdirSync(root)
    .sort()
    .flatMap(name =>
      jsonIn(path.join(root, name)).map(
        file => [`dialects/${name}-${file}`, path.join(root, name, file)] as const
      )
    )
}
