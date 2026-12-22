import { describe, expect, test } from 'bun:test'
import { notation } from '../src/validate'
import { roll } from '../src/roll'
import { cappedRandom, exceedsLimits } from '../src/results'
import { RollError } from '../src/errors'

describe('whole-roll limits', () => {
  test('counts repeats', () => {
    expect(exceedsLimits('100d6x1000', { maxTotalDice: 1000 })).toContain('1000 dice')
    expect(exceedsLimits('1d6x101', { maxPools: 100 })).toContain('100 pools')
    expect(exceedsLimits('100d6x10', { maxTotalDice: 1000, maxPools: 100 })).toBeUndefined()
  })
  test('a draw die costs one draw per die', () => {
    expect(roll(notation('1DD1000x20'), { randomFn: cappedRandom(20) }).rolls).toHaveLength(20)
  })
  test('stops a runaway explosion', () => {
    expect(() => roll('100d6!{>0}', { randomFn: cappedRandom(10_000) })).toThrow(RollError)
    expect(roll('1000d6!', { randomFn: cappedRandom(10_000) }).total).toBeGreaterThan(0)
  })
})
