/**
 * Tests for the Seeded profile (spec Section 10.9.3) through roller's conformance
 * adapter: a request's `seed` rolls with createSeededRandom, so the same seed
 * gives the same roll and different seeds give unrelated ones. Each title cites
 * the claim ids it checks; ../coverage.test.ts reads the citations.
 */
import { afterEach, describe, expect, test } from 'bun:test'
import type { ClaimsFile, VectorRequest } from '@randsum/notation-spec'
import { isSeededTest, runClaims } from '@randsum/notation-spec'
import claims from '@randsum/notation-spec/claims/v0.15.0.json'
import { evaluate } from '../adapter/evaluate'
import { specText } from '../claims/registry'

const SPEC = specText('v0.15.0')
const CLAIMS = claims as ClaimsFile

/** The adapter's answer to `notation` rolled with `seed`, as JSON for comparing. */
const seeded = (notation: string, seed: number): string => {
  const request: VectorRequest = { id: 1, notation, random: true, seed }
  return JSON.stringify(evaluate(request))
}

describe('10.9.3 Seeded', () => {
  const realRandom = Math.random
  afterEach(() => {
    Math.random = realRandom
  })

  test('[10.9.3#1] [10.9.3#5] [10.9.3#6] the same notation and seed give the same result, record included, whatever was rolled between', () => {
    const first = seeded('4d6R{<2}!L+3', 7)
    for (const seed of [1, 2, 3, 8, 9]) seeded('10d20', seed)
    expect(seeded('4d6R{<2}!L+3', 7)).toBe(first)
    expect(JSON.parse(first).record).toBeDefined()
    const repeated = seeded('4d6Lx3', 7)
    expect(seeded('4d6Lx3', 7)).toBe(repeated)
    expect(JSON.parse(repeated).results).toHaveLength(3)
  })

  test('[10.9.3#2] [10.9.3#3] a seed reproduces a roll; the spec fixes no generator', () => {
    expect(SPEC).toContain(
      'A seed lets a roll be reproduced and checked later, and lets a test or a replay see the same dice every time.'
    )
    expect(SPEC).toContain(
      'This specification fixes no generator and no form of seed, so two implementations need not give the same roll for the same seed.'
    )
    expect(seeded('3d6', 42)).toBe(seeded('3d6', 42))
  })

  test('[10.9.3#4] through the adapter a seed is any integer from 0 to 4294967295', () => {
    for (const seed of [0, 1, 2 ** 31, 4294967295]) {
      const answer = JSON.parse(seeded('10d20', seed))
      expect(answer.error).toBeUndefined()
      expect(answer.pool).toHaveLength(10)
    }
    expect(seeded('10d20', 0)).not.toBe(seeded('10d20', 4294967295))
  })

  test('[10.9.3#7] a seeded roll draws from the seed alone, never from Math.random', () => {
    Math.random = () => {
      throw new Error('a seeded roll read Math.random')
    }
    expect(JSON.parse(seeded('4d6!R{1}', 5)).error).toBeUndefined()
  })

  test('[10.9.3#8] [10.9.3#9] [10.9.3#10] the Seeded profile claim tests pass: distinct, independent and uniform across seeds', async () => {
    const report = await runClaims(CLAIMS, evaluate, 4, { seeded: true })
    const profile = report.tests.filter(t => t.seeded === true)
    expect(profile.length).toBe(CLAIMS.tests.filter(isSeededTest).length)
    expect(profile.length).toBeGreaterThan(0)
    const failing = profile
      .filter(t => t.status !== 'pass')
      .map(t => `#${t.id} ${t.notation}: ${t.reason}`)
    expect(failing).toEqual([])
  })

  test('[10.9.3#11] anyone who knows a seed can reproduce its roll', () => {
    expect(SPEC).toContain(
      'Anyone who knows a seed can reproduce its roll, so Section 13.4 applies to how seeds are chosen as it does to the generator.'
    )
    expect(seeded('1d1000', 2026)).toBe(seeded('1d1000', 2026))
  })
})
