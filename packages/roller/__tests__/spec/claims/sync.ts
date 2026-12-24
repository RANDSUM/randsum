/**
 * Brings the claim registry in step with the spec text:
 *
 *   bun packages/roller/__tests__/spec/claims/sync.ts
 *
 * A claim whose text is unchanged keeps its id. A new or reworded sentence gets
 * a new id (`<section>#<next>`), so the coverage test fails until a test cites
 * it. A claim the spec no longer makes is dropped, so a test that still cites
 * it fails too. A dropped id is kept in `retired` and never handed to a new
 * claim, so an old test cannot back a new claim by accident.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { extractClaims } from './extract'
import {
  type ClaimRecord,
  type ClaimRegistry,
  REGISTRY_PATH,
  ROOT,
  loadRegistry,
  sectionOfId
} from './registry'

const previous = loadRegistry()
const specText = readFileSync(join(ROOT, previous.spec), 'utf8')
const extracted = extractClaims(specText)

const byText = new Map<string, ClaimRecord[]>()
previous.claims.forEach(claim => {
  byText.set(claim.text, [...(byText.get(claim.text) ?? []), claim])
})

const highest = new Map<string, number>()
const allIds = [...previous.claims.map(c => c.id), ...previous.retired]
allIds.forEach(id => {
  const section = sectionOfId(id)
  const n = Number(id.slice(section.length + 1))
  highest.set(section, Math.max(highest.get(section) ?? 0, n))
})

const added: string[] = []
const claims = extracted.map(({ section, text }): ClaimRecord => {
  const same = byText.get(text)?.find(c => sectionOfId(c.id) === section)
  if (same !== undefined) {
    byText.set(
      text,
      (byText.get(text) ?? []).filter(c => c !== same)
    )
    return same
  }
  const n = (highest.get(section) ?? 0) + 1
  highest.set(section, n)
  const id = `${section}#${n}`
  added.push(id)
  return { id, text }
})

const kept = new Set(claims)
const dropped = previous.claims.filter(c => !kept.has(c))

const registry: ClaimRegistry = {
  spec: previous.spec,
  claims,
  retired: [...previous.retired, ...dropped.map(c => c.id)]
}
writeFileSync(REGISTRY_PATH, `${JSON.stringify(registry, null, 2)}\n`)

console.warn(`${claims.length} claims: ${added.length} new, ${dropped.length} dropped.`)
added.forEach(id => console.warn(`  new      ${id}`))
dropped.forEach(c => console.warn(`  dropped  ${c.id}  ${c.text.slice(0, 70)}`))
