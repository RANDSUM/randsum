import { describe, expect, test } from 'bun:test'
import { RandsumError } from '@randsum/roller/errors'
import { rollNotation } from '../src/tools/roll'

describe('rollNotation', () => {
  test('reports every die as first rolled, dropped dice included', () => {
    const [pool] = rollNotation({ notation: '4d6L', seed: 7 }).pools
    expect(pool?.initialRolls).toHaveLength(4)
    expect(pool?.rolls).toHaveLength(3)
    const dropped = [...(pool?.initialRolls ?? [])].sort((a, b) => a - b)[0]
    expect([...(pool?.rolls ?? []), dropped].sort()).toEqual([...(pool?.initialRolls ?? [])].sort())
  })

  test('rolls basic notation within range', () => {
    const result = rollNotation({ notation: '1d20' })
    expect(result.notation).toBe('1d20')
    expect(result.total).toBeGreaterThanOrEqual(1)
    expect(result.total).toBeLessThanOrEqual(20)
    expect(result.pools).toHaveLength(1)
    expect(result.pools[0]?.rolls).toHaveLength(1)
    expect(typeof result.description).toBe('string')
  })

  test('is deterministic for a given seed', () => {
    const a = rollNotation({ notation: '4d6L', seed: 42 })
    const b = rollNotation({ notation: '4d6L', seed: 42 })
    expect(a.total).toBe(b.total)
    expect(a.pools[0]?.rolls).toEqual(b.pools[0]?.rolls ?? [])
  })

  test('different seeds generally differ', () => {
    const a = rollNotation({ notation: '20d20', seed: 1 })
    const b = rollNotation({ notation: '20d20', seed: 2 })
    expect(a.total).not.toBe(b.total)
  })

  test('produces valid faces for negative seeds', () => {
    // Regression: a negative seed used to drive the LCG negative (JS `%` keeps
    // the dividend's sign), yielding random values in (-1, 0) and impossible
    // dice faces (e.g. 4d6 seed -1000 -> [0,-2,-5,-2], total -9).
    const result = rollNotation({ notation: '4d6', seed: -1000 })
    expect(result.total).toBeGreaterThanOrEqual(4)
    expect(result.total).toBeLessThanOrEqual(24)
    for (const roll of result.pools[0]?.rolls ?? []) {
      expect(roll).toBeGreaterThanOrEqual(1)
      expect(roll).toBeLessThanOrEqual(6)
    }
  })

  test('combines multiple pools when notation has arithmetic', () => {
    const result = rollNotation({ notation: '2d6+3', seed: 7 })
    expect(result.total).toBeGreaterThanOrEqual(5)
    expect(result.total).toBeLessThanOrEqual(15)
  })

  test('names the faces of dice with words on them, and only of those', () => {
    const [words] = rollNotation({ notation: '3d{fire,ice}L', seed: 7 }).pools
    expect(words?.faces).toEqual(words?.rolls.map(value => (value === 1 ? 'fire' : 'ice')))
    expect(rollNotation({ notation: '2d6' }).pools[0]).not.toHaveProperty('faces')
  })

  test('throws with a suggestion on invalid notation', () => {
    expect(() => rollNotation({ notation: 'not-dice' })).toThrow(/Invalid dice notation/)
    const caught = (() => {
      try {
        rollNotation({ notation: 'not-dice' })
        return undefined
      } catch (error) {
        return error
      }
    })()
    expect(caught).toBeInstanceOf(RandsumError)
    expect((caught as RandsumError).code).toBe('INVALID_NOTATION')
  })
})
