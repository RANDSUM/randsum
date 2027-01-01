import { getCollection } from 'astro:content'
import { COMPANION_KINDS } from './document'

export async function getVersions(): Promise<string[]> {
  const entries = await getCollection('specs')
  return entries
    .map(e => e.id)
    .sort((a, b) => {
      const parse = (v: string): { maj: number; min: number; preRelease: string | undefined } => {
        const clean = v.replace(/^v/, '')
        const [numPart, preRelease] = clean.split('-') as [string, string | undefined]
        const [maj = 0, min = 0] = numPart.split('.').map(Number)
        return { maj, min, preRelease }
      }
      const pa = parse(a)
      const pb = parse(b)
      if (pa.maj !== pb.maj) return pa.maj - pb.maj
      if (pa.min !== pb.min) return pa.min - pb.min
      // Pre-release sorts before release (1.0-alpha < 1.0)
      if (pa.preRelease && !pb.preRelease) return -1
      if (!pa.preRelease && pb.preRelease) return 1
      return (pa.preRelease ?? '').localeCompare(pb.preRelease ?? '')
    })
}

export async function getLatestVersion(): Promise<string> {
  const versions = await getVersions()
  const latest = versions[versions.length - 1]
  if (latest === undefined) throw new Error('No spec versions found')
  return latest
}

export async function isLatestVersion(v: string): Promise<boolean> {
  const latest = await getLatestVersion()
  return v === latest
}

/**
 * A version's documents: the core at its own path, then each companion the
 * package carries for it (RDN Conformance, the Implementer's Guide).
 */
export async function documentsOf(
  version: string
): Promise<{ readonly path: string; readonly label: string }[]> {
  const companions = await getCollection('companions')
  return [
    { path: '', label: 'RANDSUM Dice Notation' },
    ...COMPANION_KINDS.filter(({ kind }) =>
      companions.some(c => c.id === `${kind}/${version}`)
    ).map(({ kind, label }) => ({ path: `${kind}/`, label }))
  ]
}
