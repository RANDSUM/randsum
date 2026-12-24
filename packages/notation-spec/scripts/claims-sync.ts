/**
 * Brings the claims file in step with the spec text:
 *
 *   bun packages/notation-spec/scripts/claims-sync.ts
 *
 * A claim whose text is unchanged keeps its id, its check and the tests that
 * cite it. A new or reworded sentence gets a new id (`<section>#<next>`) and
 * `check: "test"`, so `__tests__/claims.test.ts` fails until a claim test cites
 * it or it is marked `declaration` or `document` with a reason. A claim the spec
 * no longer makes is dropped, and so is its id from every test; a test left
 * citing nothing fails too. A dropped id is kept in `retired` and never handed to
 * a new claim, so an old test cannot back a new claim by accident.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Claim, ClaimsFile } from '../src/types'
import { extractClaims } from './claims-extract'

const ROOT = join(import.meta.dir, '..')
const PATH = join(ROOT, 'claims/v0.11.0.json')

const sectionOfId = (id: string): string => id.slice(0, id.lastIndexOf('#'))

const previous = JSON.parse(readFileSync(PATH, 'utf8')) as ClaimsFile
const extracted = extractClaims(readFileSync(join(ROOT, previous.spec), 'utf8'))

const byText = new Map<string, Claim[]>()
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
const claims = extracted.map(({ section, text }): Claim => {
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
  return { id, text, check: 'test' }
})

const kept = new Set(claims)
const dropped = previous.claims.filter(c => !kept.has(c))
const droppedIds = new Set(dropped.map(c => c.id))

const file: ClaimsFile = {
  ...previous,
  claims,
  retired: [...previous.retired, ...droppedIds],
  tests: previous.tests.map(t => ({ ...t, claims: t.claims.filter(id => !droppedIds.has(id)) }))
}
writeFileSync(PATH, `${JSON.stringify(file, null, 2)}\n`)

console.warn(`${claims.length} claims: ${added.length} new, ${dropped.length} dropped.`)
added.forEach(id => console.warn(`  new      ${id}`))
dropped.forEach(c => console.warn(`  dropped  ${c.id}  ${c.text.slice(0, 70)}`))
console.warn(
  'Then run `bunx biome format --write packages/notation-spec/claims` from the repo root.'
)
