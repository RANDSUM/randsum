/**
 * Every claim of the RDN spec is backed by a roller test that cites the claim's
 * id (Jrvs: a test for every claim, even one a conformance vector also covers).
 * A claim about behavior is tested against the roller; a claim about the
 * document itself (a definition, a reference, a cross-reference) is tested
 * against the spec text, in s00-document.test.ts.
 *
 * The claims live in packages/notation-spec/claims/v0.10.0.json, whose own
 * tests hold it to the spec text. When the spec text changes, run
 * `bun packages/notation-spec/scripts/claims-sync.ts` and back each new claim
 * it lists here and with a claim test there.
 */
import { describe, expect, test } from 'bun:test'
import { citations, loadRegistry } from './claims/registry'

const SYNC = 'bun packages/notation-spec/scripts/claims-sync.ts'

const registry = loadRegistry()
const cited = citations()
const ids = new Set(registry.claims.map(c => c.id))

describe('RDN spec claim coverage', () => {
  test('claim ids are unique', () => {
    expect(ids.size).toBe(registry.claims.length)
  })

  test('no live claim reuses a retired id', () => {
    expect(registry.retired.filter(id => ids.has(id))).toEqual([])
  })

  test('every claim is cited by a test', () => {
    const untested = registry.claims.filter(c => !cited.has(c.id)).map(c => `${c.id}  ${c.text}`)
    expect(untested, 'Add a test titled with each of these ids').toEqual([])
  })

  test('every claim a test cites exists', () => {
    const stale = [...cited]
      .filter(([id]) => !ids.has(id))
      .map(([id, files]) => `${id} in ${files.join(', ')}`)
    expect(stale, `The spec no longer makes these claims: re-point the tests (${SYNC})`).toEqual([])
  })
})
