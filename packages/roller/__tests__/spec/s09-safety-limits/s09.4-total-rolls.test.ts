import { describe, expect, test } from 'bun:test'
import { roll } from '../../../src/roll'
import { validateNotation } from '../../../src/validate'
import { NotationParseError, RollError, ValidationError } from '../../../src/errors'
import { MAX_TOTAL_ROLLS } from '../../../src/lib/utils/validation'

// RDN 9.4: one notation's die rolls are bounded across pools, repeats,
// explosions and rerolls, and the bound is an error, never a truncated roll.
describe('S09.4 — total die rolls', () => {
  test(`the bound is ${MAX_TOTAL_ROLLS.toLocaleString('en')}`, () => {
    expect(MAX_TOTAL_ROLLS).toBe(1_000_000)
  })

  test.each(['10000d1000000x1000', '10000d6x101', '5000d6+5000d6x101', '5000d6x201'])(
    '%s is rejected before rolling',
    notation => {
      expect(validateNotation(notation).valid).toBe(false)
      expect(() => roll(notation)).toThrow(NotationParseError)
    }
  )

  test('the bound counts every argument of one roll() call', () => {
    expect(() => roll('10000d6x60', '10000d6x60')).toThrow(ValidationError)
    expect(() => roll({ quantity: 10000, sides: 6 }, '10000d6x100')).toThrow(ValidationError)
  })

  test('the message names the dice asked for and the bound', () => {
    expect(() => roll('10000d6x101')).toThrow(/1010000 dice, more than the 1000000/)
  })

  test('explosions past the bound are an error at evaluation', () => {
    expect(validateNotation('10000d6!{>=1}x100').valid).toBe(true)
    expect(() => roll('10000d6!{>=1}x100')).toThrow(RollError)
  })

  test('geometric sequences count towards the bound', () => {
    expect(() => roll('10000g1')).toThrow(RollError)
  })

  test('a roll at the bound still rolls', () => {
    expect(validateNotation('10000d6x100').valid).toBe(true)
    expect(roll('1000d6x100').rolls).toHaveLength(100)
  })

  // It draws a million values before the bound stops it: about 3s locally,
  // more on a shared CI runner, so it gets more than the default 5s.
  test('a custom random source is counted too', () => {
    expect(() => roll('10000d2!{>=1}x100', { randomFn: () => 0.99 })).toThrow(RollError)
  }, 30_000)
})
