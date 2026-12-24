import { describe, expect, test } from 'bun:test'
import { RandsumError, RollError } from '../../../src/errors'
import { MAX_TOTAL_ROLLS } from '../../../src/lib/utils/validation'
import { LIMITS } from '../../../src/core/reject'

const MAX_QUANTITY = LIMITS.quantity
import { roll } from '../../../src/roll'
import type { DiceNotation, RollConfig } from '../../../src'
import { expectRejected, queue, rolled } from '../support'

const alwaysMax = (): number => 0.99

describe('9 Safety and limits', () => {
  test.each(['1d6!', '1d6!!', '1d6!p', '1d6!s{6}', '1d6W', 'g6', '1d6R{>=1}'])(
    '[9#1] [9.1#5] [13.6#1] [13.1#2] every evaluation is finite under the default limits: %s',
    notation => {
      expect(Number.isFinite(roll(notation as DiceNotation, { randomFn: alwaysMax }).total)).toBe(
        true
      )
    }
  )

  test('[9.1#4] no option removes a limit', () => {
    const config = { randomFn: alwaysMax, explodeLimit: Infinity, maxDepth: 0 } as RollConfig
    expect(roll('1d6!' as DiceNotation, config).rolls[0]?.rolls).toHaveLength(1001)
  })

  test('[9.2#1] [4.3#7] a geometric die stops after 1000 iterations', () => {
    const r = roll('g6', { randomFn: alwaysMax })
    expect(r.total).toBe(6000)
  })
})

describe('9.4 Pool size and numeric range', () => {
  test('[9.4#1] [9.4#3] [13.1#1] [13.1#3] the bound counts every die roll: quantity, explosions and repeats multiply', () => {
    expect(() => roll('10000d1000000!x1000')).toThrow(RandsumError)
    expect(() => roll('10000g1')).toThrow(RollError)
  })

  test('[9.4#2] [9.4#4] [9.4#5] [9.5#11] [9.5#4] [13.1#4] the bound is at most 10,000,000 and is an error, before or during the roll', () => {
    expect(MAX_TOTAL_ROLLS).toBeLessThanOrEqual(10_000_000)
    expectRejected('10000d6x1001')
    expect(() => roll('10000d2!x100', { randomFn: alwaysMax })).toThrow(RollError)
  })

  test('[9.4#6] the quantity maximum is at least 1000', () => {
    expect(MAX_QUANTITY).toBeGreaterThanOrEqual(1000)
    expectRejected(`${MAX_QUANTITY + 1}d6`)
  })

  test('[9.4#7] the repeat limit applies to the product of repeats', () => {
    expectRejected('1d6x1000x1000x1000')
    expectRejected('1000d6x1000x1001')
  })

  test('[9.4#8] [9.4#9] [13.2#4] [13.2#2] [13.2#3] operands, pool values and totals are exact integers, or an error', () => {
    expectRejected('1d6+99999999999999999999')
    expectRejected('1d6*1.5')
    expect(() => roll('1000d1000000**999999999**999999999' as DiceNotation)).toThrow()
    expect(() => roll('2d6*999999999999999', { randomFn: alwaysMax })).toThrow(RandsumError)
    expect(Number.isInteger(rolled('3d6+2*3//2', [1, 2, 3]).total)).toBe(true)
  })
})

describe('9.5 Error semantics', () => {
  test.each(['4d', 'd', '2d6+', '4d6R{', 'd0', '0d6', 'z0', '2d6//0', '4d6K2kl'])(
    '[9.5#1] [9.5#2] [9.5#5] [9.5#7] [9.5#9] [9.5#10] [1.3#3] [1.4#8] invalid notation throws before rolling and returns nothing: %s',
    n => expectRejected(n)
  )

  test('[9.5#5] the error is a RandsumError', () => {
    expect(() => roll('4d' as DiceNotation)).toThrow(RandsumError)
  })

  test('[9.5#11] [9.5#4] [6.5.3#8] errors found during evaluation also return no result', () => {
    const random = queue(
      6,
      Array.from({ length: 300 }, () => 3)
    )
    const attempt = (): unknown => roll('2d6U', { randomFn: random })
    expect(attempt).toThrow(RandsumError)
  })
})

describe('10.8 Canonical form', () => {
  test.each([
    'z6',
    '4d6L!',
    '4d6!L',
    '2d6+3[fire]',
    'dF.2',
    'd{a,b}',
    '3DD6',
    'g6+1',
    '4d6C{>5}R{1}',
    '4d6K3',
    '2d20kh1'
  ])('[10.8#1] [10.8#2] the canonical form of %s re-parses to the same roll', async notation => {
    const { validateNotation } = await import('../../../src/validate')
    const first = validateNotation(notation)
    if (!first.valid) throw new Error(first.error.message)
    const canonical = first.notation.join('')
    const second = validateNotation(canonical)
    if (!second.valid) throw new Error(`${canonical}: ${second.error.message}`)
    expect(second.options).toEqual(first.options)
    expect(Object.keys(second.options[0]?.modifiers ?? {})).toEqual(
      Object.keys(first.options[0]?.modifiers ?? {})
    )
  })
})
