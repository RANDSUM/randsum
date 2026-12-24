import { describe, expect, test } from 'bun:test'
import { announce, roll } from '@randsum/games/daggerheart'
import { createSeededRandom } from '@randsum/roller/random'
import { STRESS_ITERATIONS } from './stressIterations'

describe('daggerheart announce', () => {
  test('headline reads the total with the winning die when no difficulty is given', () => {
    Array.from({ length: STRESS_ITERATIONS }).forEach(() => {
      const r = roll({ modifier: 2 })
      expect(r.success).toBeUndefined()
      expect(r.margin).toBeUndefined()
      if (r.result === 'critical_hope') expect(r.headline).toBe('Critical Success!')
      if (r.result === 'hope') expect(r.headline).toBe(`${r.total} with Hope`)
      if (r.result === 'fear') expect(r.headline).toBe(`${r.total} with Fear`)
    })
  })

  test('difficulty sets success and margin; a critical always succeeds', () => {
    Array.from({ length: STRESS_ITERATIONS }).forEach(() => {
      const r = roll({ difficulty: 15 })
      expect(r.margin).toBe(r.total - 15)
      const expected = r.result === 'critical_hope' ? true : r.total >= 15
      expect(r.success).toBe(expected)
      if (r.result === 'hope') {
        expect(r.headline).toBe(expected ? 'Success with Hope' : 'Failure with Hope')
      }
      if (r.result === 'fear') {
        expect(r.headline).toBe(expected ? 'Success with Fear' : 'Failure with Fear')
      }
    })
  })

  test('effects follow the outcome', () => {
    Array.from({ length: STRESS_ITERATIONS }).forEach(() => {
      const r = roll()
      const expected =
        r.result === 'critical_hope'
          ? { hope: 1, stress: -1 }
          : r.result === 'hope'
            ? { hope: 1 }
            : { fear: 1 }
      expect(r.effects).toEqual(expected)
    })
  })

  test('a reaction roll changes nothing', () => {
    Array.from({ length: 50 }).forEach(() => {
      expect(roll({ reaction: true }).effects).toEqual({})
    })
  })
})

describe('announce() for a saved roll', () => {
  test('repeats what roll() announced, from the stored total and result', () => {
    Array.from({ length: STRESS_ITERATIONS }).forEach((_, i) => {
      const input = { modifier: 3, difficulty: 12 + (i % 6), reaction: i % 5 === 0 }
      const r = roll(input)
      const saved = JSON.parse(JSON.stringify({ total: r.total, result: r.result }))
      expect(announce(saved, input)).toEqual({
        headline: r.headline,
        success: r.success,
        margin: r.margin,
        effects: r.effects
      })
    })
  })

  test('reads the headline from the total alone', () => {
    expect(announce({ total: 13, result: 'hope' })).toEqual({
      headline: '13 with Hope',
      success: undefined,
      margin: undefined,
      effects: { hope: 1 }
    })
    expect(announce({ total: 40, result: 'fear' }, { difficulty: 15 }).headline).toBe(
      'Success with Fear'
    )
    expect(announce({ total: 9, result: 'critical_hope' }, { difficulty: 20 })).toEqual({
      headline: 'Critical Success!',
      success: true,
      margin: -11,
      effects: { hope: 1, stress: -1 }
    })
    expect(announce({ total: 9, result: 'critical_hope' }, { reaction: true }).effects).toEqual({})
  })

  test('refuses a roll it cannot read', () => {
    // @ts-expect-error -- testing runtime validation
    expect(() => announce({ total: 9, result: 'doom' })).toThrow('unknown result')
    // @ts-expect-error -- testing runtime validation
    expect(() => announce({ result: 'hope' })).toThrow("a roll's total and result")
    // @ts-expect-error -- testing runtime validation
    expect(() => announce(null)).toThrow("a roll's total and result")
    expect(() => announce({ total: 9, result: 'hope' }, { difficulty: 0 })).toThrow()
  })
})

describe('randomFn', () => {
  test('the same seed gives the same roll', () => {
    const a = roll({ rollingWith: 'Advantage' }, { randomFn: createSeededRandom(7) })
    const b = roll({ rollingWith: 'Advantage' }, { randomFn: createSeededRandom(7) })
    expect(a.total).toBe(b.total)
    expect(a.details).toEqual(b.details)
    expect(a.headline).toBe(b.headline)
  })

  test('every die comes from the given source', () => {
    // 0.999… is the top face of every die
    const r = roll({ rollingWith: 'Advantage' }, { randomFn: () => 0.9999 })
    expect(r.details.hope.roll).toBe(12)
    expect(r.details.fear.roll).toBe(12)
    expect(r.details.extraDie?.advantageRoll).toBe(6)
    expect(r.result).toBe('critical_hope')
  })
})
