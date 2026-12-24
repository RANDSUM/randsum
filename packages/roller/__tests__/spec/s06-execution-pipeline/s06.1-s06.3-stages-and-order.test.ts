import { describe, expect, test } from 'bun:test'
import { roll } from '../../../src/roll'
import type { DiceNotation } from '../../../src'
import { RANDSUM_MODIFIERS } from '../../../src/modifiers'
import { expectSameRoll, queue, rolled } from '../support'

const STAGE_1 = ['cap', 'replace']
const STAGE_2 = [
  'reroll',
  'explode',
  'compound',
  'penetrate',
  'explodeSequence',
  'wildDie',
  'unique',
  'drop',
  'keep'
]
const STAGE_3 = ['count', 'multiply', 'plus', 'minus', 'integerDivide', 'modulo', 'multiplyTotal']

function priorityOf(name: string): number {
  const modifier = RANDSUM_MODIFIERS.find(m => m.name === name)
  if (modifier === undefined) throw new Error(`no modifier ${name}`)
  return modifier.priority
}

/** How many random draws one roll of `notation` makes on these dice. */
function draws(notation: string, values: readonly number[]): number {
  const random = queue(6, values)
  roll(notation as DiceNotation, { randomFn: random })
  return random.calls()
}

describe('6 Execution pipeline', () => {
  test('[6#1] [6.1#1] modifiers run as Section 6 specifies, in three stages and two phases', () => {
    // Pool phase in written order (drop, then explode), then the total phase
    // (Count), then arithmetic by precedence (+ 2 * 2).
    const { pool, total } = rolled('4d6L!#{>3}+2*2', [1, 6, 3, 4, 2])
    expect(pool).toEqual([6, 3, 4, 2])
    expect(total).toBe(2 + 4)
  })
})

describe('6.1 Three stages', () => {
  test.each(STAGE_1)(
    '[6.1#2] [3.3#1] Stage 1 modifiers carry priorities from 10 to 39: %s',
    name => {
      expect(priorityOf(name)).toBeGreaterThanOrEqual(10)
      expect(priorityOf(name)).toBeLessThanOrEqual(39)
    }
  )

  test.each(STAGE_2)(
    '[6.1#5] [3.3#2] Stage 2 modifiers carry priorities from 40 to 69: %s',
    name => {
      expect(priorityOf(name)).toBeGreaterThanOrEqual(40)
      expect(priorityOf(name)).toBeLessThanOrEqual(69)
    }
  )

  test.each(STAGE_3)(
    '[6.1#8] [3.3#3] Stage 3 modifiers carry priorities from 80 to 100: %s',
    name => {
      expect(priorityOf(name)).toBeGreaterThanOrEqual(80)
      expect(priorityOf(name)).toBeLessThanOrEqual(100)
    }
  )

  test('[6.1#3] [6.1#4] [3.3#1] [3.3#4] Stage 1 shapes values in place, draws nothing and keeps the pool size', () => {
    expect(draws('4d6C{>4}V{1=2}', [6, 1, 5, 2])).toBe(4)
    expect(rolled('4d6C{>4}V{1=2}', [6, 1, 5, 2]).pool).toEqual([4, 2, 4, 2])
  })

  test('[6.1#6] [6.1#7] [3.3#2] Stage 2 holds deterministic pool operations and stochastic ones that draw further values', () => {
    expect(draws('4d6L', [6, 1, 5, 2])).toBe(4)
    expect(draws('4d6R{1}', [6, 1, 5, 2, 3])).toBe(5)
    expect(draws('4d6!', [6, 1, 5, 2, 3])).toBe(5)
  })

  test('[6.1#9] [3.3#3] [3.3#4] Stage 3 operates on the total and changes no die value', () => {
    const plain = rolled('4d6', [6, 1, 5, 2])
    const scaled = rolled('4d6#{>4}*3+1', [6, 1, 5, 2])
    expect(scaled.pool).toEqual(plain.pool)
    expect(scaled.total).toBe(2 * 3 + 1)
  })

  test('[6.1#10] [6.1#11] [3.3#5] [3.1#3] the pool phase runs as one in written order, whatever the stage', () => {
    // Explode (Stage 2) is written before Cap (Stage 1), so it runs first.
    expect(rolled('2d6!C{<3}', [6, 1, 2]).pool).toEqual([6, 3, 3])
    expect(rolled('2d6C{<3}!', [6, 1, 2]).pool).toEqual([6, 3, 2])
  })
})

describe('6.2 Two channels', () => {
  test('[6.2#1] [6.2#2] [6.2#3] [3.5#1] Stage 1 and 2 modifiers write the pool, and the next modifier reads it', () => {
    // Replace makes the 1 a 6, which the explosion that follows then triggers on.
    expect(rolled('2d6V{1=6}!', [1, 2, 4]).pool).toEqual([6, 2, 4])
  })

  test('[6.2#4] [6.2#5] [3.5#2] Stage 3 modifiers write the total, and the pool passes through', () => {
    const { pool, total } = rolled('3d6*2-1', [1, 2, 3])
    expect(pool).toEqual([1, 2, 3])
    expect(total).toBe(11)
  })

  test('[6.2#6] [3.5#3] [3.6#2] [3.6#3] each modifier writes one channel: pool modifiers leave the sum as the total', () => {
    const { pool, total } = rolled('4d6L!C{>5}', [1, 6, 3, 4, 2])
    expect(total).toBe(pool.reduce<number>((sum, v) => sum + Number(v), 0))
  })

  test('[6.2#8] [6.2#9] the total is the final pool summed, then each Stage 3 modifier in written order, then arithmetic', () => {
    expect(rolled('4d6#{>3}ms{3}', [5, 4, 1, 2]).total).toBe(-1)
    expect(rolled('2d6+3*2', [3, 4]).total).toBe(7 + 3 * 2)
    expect(rolled('2d6*2+3', [3, 4]).total).toBe(7 * 2 + 3)
  })
})

describe('6.3 Execution order', () => {
  test('[6.3#1] [6.3#2] [abstract#3] [8.5#2] written order, pool phase first, total phase after it', () => {
    expect(rolled('4d6L!+2', [1, 6, 3, 4, 2]).total).toBe(17)
  })

  test('[6.3#3] [8.5#3] [8.5#4] 4d6L! drops, then explodes', () => {
    expect(rolled('4d6L!', [1, 6, 3, 4, 2]).pool).toEqual([6, 3, 4, 2])
  })

  test('[6.3#3] [8.5#5] [8.5#6] 4d6!L explodes, then drops the lowest of the expanded pool', () => {
    expect(rolled('4d6!L', [1, 6, 3, 4, 2]).pool).toEqual([6, 3, 4, 2])
    expect(rolled('4d6!L', [2, 6, 3, 4, 1]).pool).toEqual([2, 6, 3, 4])
    expect(rolled('4d6L!', [2, 6, 3, 4, 1]).pool).toEqual([6, 3, 4, 1])
  })

  test('[6.3#4] 4d6C{>5}L caps then drops; 4d6LC{>5} drops then caps', () => {
    expect(rolled('4d6C{>5}L', [6, 6, 1, 3]).pool).toEqual([5, 5, 3])
    expect(rolled('4d6LC{>5}', [6, 6, 1, 3]).pool).toEqual([5, 5, 3])
    // With Cap {<3} the order shows: capping first raises the 1 that Drop would remove.
    expect(rolled('4d6C{<3}L', [1, 2, 4, 5]).pool).toEqual([3, 4, 5])
    expect(rolled('4d6LC{<3}', [1, 2, 4, 5]).pool).toEqual([3, 4, 5])
    expect(rolled('3d6C{<3}H', [1, 6, 4]).pool).toEqual([3, 4])
    expect(rolled('3d6HC{<3}', [1, 6, 4]).pool).toEqual([3, 4])
  })

  test('[6.3#11] arithmetic follows precedence: 2d6+3*2 is sum + 6', () => {
    expect(rolled('2d6+3*2', [3, 4]).total).toBe(13)
  })

  test('[6.3#11] 2d6*2+3 doubles, then adds 3', () => {
    expect(rolled('2d6*2+3', [3, 4]).total).toBe(17)
  })

  test('[6.3#7] a modifier whose repeats merge runs once, where first written', () => {
    expectSameRoll('4d6LL', '4d6L2', [3, 5, 2, 6])
    expectSameRoll('4d6LL!', '4d6L2!', [1, 2, 6, 3, 5])
    expectSameRoll('4d6UU!', '4d6U!', [1, 2, 6, 3, 5])
  })

  test('[6.3#8] structured options apply in the order given, total modifiers last', () => {
    const random = queue(6, [1, 6, 3, 4, 2])
    const dropFirst = roll(
      { sides: 6, quantity: 4, modifiers: { plus: 2, drop: { lowest: 1 }, explode: true } },
      { randomFn: random }
    )
    expect(dropFirst.rolls[0]?.rolls).toEqual([6, 3, 4, 2])
    expect(dropFirst.total).toBe(17)
    const explodeFirst = roll(
      { sides: 6, quantity: 4, modifiers: { explode: true, drop: { lowest: 1 } } },
      { randomFn: queue(6, [2, 6, 3, 4, 1]) }
    )
    expect(explodeFirst.rolls[0]?.rolls).toEqual([2, 6, 3, 4])
  })

  test('[6.3#9] [2#22] priority does not order execution: Keep (66) before Explode (50) runs first', () => {
    expect(priorityOf('keep')).toBeGreaterThan(priorityOf('explode'))
    expect(rolled('4d6K3!', [1, 6, 3, 4, 2]).pool).toEqual([6, 3, 4, 2])
  })
})
