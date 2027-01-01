import { describe, expect, test } from 'bun:test'
import { createSeededRandom } from '../../../src/random'
import { roll } from '../../../src/roll'
import type { DiceNotation } from '../../../src'
import { expectAccepted, expectRejected, rolled, rolledAtRandom } from '../support'

const SAMPLES = 2000

function histogram(notation: string, n = SAMPLES): Map<number | string, number> {
  const random = createSeededRandom(7)
  const counts = new Map<number | string, number>()
  Array.from({ length: n }).forEach(() => {
    const r = roll(notation as DiceNotation, { randomFn: random })
    const values = r.rolls[0]?.customResults ?? r.rolls[0]?.rolls ?? []
    values.forEach(v => counts.set(v, (counts.get(v) ?? 0) + 1))
  })
  return counts
}

describe('4.1 Standard dice', () => {
  test('[4.1#2] NdS: N is the quantity, defaulting to 1, and S the sides', () => {
    expect(rolled('3d8', [1, 8, 4]).pool).toEqual([1, 8, 4])
    expect(rolled('d8', [5]).pool).toEqual([5])
  })

  test('[4.1#3] [4.1#4] [4.1#5] [4.1#6] [4.6#1] values are uniform integers over 1 to S', () => {
    const counts = histogram('1d6')
    expect([...counts.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6])
    counts.forEach(n => expect(Math.abs(n / SAMPLES - 1 / 6)).toBeLessThan(0.03))
  })

  test.each(['d0', '0d6', '4d06', '04d6', 'd-6', '1.5d6', 'd6.5'])(
    '[4.1#7] N and S are positive integers with no leading zero: %s is rejected',
    notation => expectRejected(notation)
  )

  test('[4.1#8] S from 1 through 1000 is supported', () => {
    expect(rolled('1d1', [1]).total).toBe(1)
    expect(rolled('1d1000', [1000]).total).toBe(1000)
    expectAccepted('1d999')
  })
})

describe('4.2 Custom Faces', () => {
  test('[4.2#2] [4.2#5] [4.6#2] Nd{...} takes a quantity and picks from the listed faces', () => {
    const { pool } = rolled('2d{fire,ice,lightning}', [2, 1])
    expect(pool).toEqual(['ice', 'fire'])
    expect(rolled('d{a,b}', [2]).pool).toEqual(['b'])
  })

  test('[4.2#3] [4.2#6] a Custom Faces die selects uniformly from its faces', () => {
    const counts = histogram('d{a,b,c,d}')
    expect([...counts.keys()].sort()).toEqual(['a', 'b', 'c', 'd'])
    counts.forEach(n => expect(Math.abs(n / SAMPLES - 0.25)).toBeLessThan(0.03))
  })

  test('[4.2#7] duplicate faces weight the distribution: d{1,1,2} shows 1 two times in three', () => {
    const counts = histogram('d{1,1,2}')
    expect(Math.abs((counts.get(1) ?? 0) / SAMPLES - 2 / 3)).toBeLessThan(0.03)
  })

  test('[4.2#4] [4.2#8] a face is text, other than , and }, and spaces around it are trimmed', () => {
    expect(rolled('d{fire, ice}', [2]).pool).toEqual(['ice'])
    expect(rolled('d{ big axe }', [1]).pool).toEqual(['big axe'])
    expectAccepted('d{héros,🐉}')
  })

  test.each(['d{a,}', 'd{,a}', 'd{}', 'd{a,,b}', 'd{ ,a}'])(
    '[4.2#9] every face is non-empty: %s is rejected',
    notation => expectRejected(notation)
  )

  test('[4.2#13] integer faces, negative included, are numeric and sum', () => {
    const { pool, total } = rolled('2d{-2,0,5}', [1, 3])
    expect(pool).toEqual([-2, 5])
    expect(total).toBe(3)
    expect(rolled('3d{-1,01,2}', [1, 2, 3]).total).toBe(2)
    expect(rolled('2d{+1,2}', [1, 2]).pool).toEqual(['+1', '2'])
  })

  test('[4.2#11] string faces leave the pool as strings, with no sum given as the result', () => {
    const { pool, result } = rolled('2d{a,b}', [1, 2])
    expect(pool).toEqual(['a', 'b'])
    expect(result.values).toEqual(['a', 'b'])
    expect(typeof result.values[0]).toBe('string')
  })
})

describe('4.3 Geometric dice', () => {
  test('[4.3#2] [4.3#3] [4.6#3] gN and QgN roll open-ended sequences', () => {
    expect(rolled('g6', [6, 6, 3]).total).toBe(15)
    expect(rolled('2g6', [6, 2, 4]).total).toBe(12)
  })

  test('[4.3#4] [4.3#5] each value of the sequence is an integer from 1 to N', () => {
    Array.from({ length: 200 }).forEach(() => {
      rolledAtRandom('g4').result.rolls[0]?.rolls.forEach(v => {
        expect(Number.isInteger(v)).toBe(true)
        expect(v).toBeGreaterThanOrEqual(1)
        expect(v).toBeLessThanOrEqual(4)
      })
    })
  })

  test('[4.3#6] [4.3#8] a geometric die rolls again while it shows N, summing every value', () => {
    expect(rolled('g6', [6, 6, 6, 1]).total).toBe(19)
    expect(rolled('g6', [5]).total).toBe(5)
  })

  test('[4.3#7] [4.3#9] the sequence stops at the safety limit, so g1 reaches it', () => {
    const { total } = rolledAtRandom('g1')
    expect(total).toBe(1000)
  })

  test.each([
    'g6C{>3}',
    'g6V{1=2}',
    'g6R{1}',
    'g6U',
    'g6!',
    'g6!!',
    'g6!p',
    'g6!s{8}',
    'g6!i',
    'g6L',
    'g6H',
    'g6D{1}',
    'g6K',
    'g6W',
    '3g6#{>6}',
    'g6S{3}',
    'g6sa'
  ])('[4.3#10] [4.3#11] [4.6#10] a modifier that reads single dice is rejected on gN: %s', n =>
    expectRejected(n)
  )

  test.each(['g6+3', '2g6*2', 'g6-1', 'g6ms{3}', 'g6//2', 'g6%3', 'g6**2'])(
    '[4.3#10] [4.3#11] [4.6#10] the Scale modifiers are valid on gN: %s',
    n => expectAccepted(n)
  )
})

describe('4.4 Draw dice', () => {
  test('[4.4#2] [4.4#3] [4.6#4] QDDN and QddN draw without replacement', () => {
    const { pool } = rolledAtRandom('6DD6')
    expect([...pool].sort()).toEqual([1, 2, 3, 4, 5, 6])
    expect(rolledAtRandom('3dd6').pool).toHaveLength(3)
  })

  test('[4.4#4] [4.4#5] [4.4#6] [4.4#7] each value of one pass is a distinct integer from 1 to N', () => {
    Array.from({ length: 100 }).forEach(() => {
      const { pool } = rolledAtRandom('4DD6')
      expect(new Set(pool).size).toBe(4)
      pool.forEach(v => expect([1, 2, 3, 4, 5, 6] as (number | string)[]).toContain(v))
    })
  })

  test('[4.4#8] [4.4#9] past N the face set is reshuffled: 8DD6 is a permutation of 1..6 then 2 more', () => {
    Array.from({ length: 100 }).forEach(() => {
      const { pool } = rolledAtRandom('8DD6')
      expect(pool).toHaveLength(8)
      expect([...pool.slice(0, 6)].sort()).toEqual([1, 2, 3, 4, 5, 6])
      expect(pool[6]).not.toBe(pool[7])
    })
  })

  test('[4.4#10] every ordering of a pass is equally likely', () => {
    const random = createSeededRandom(11)
    const counts = new Map<string, number>()
    const n = 6000
    Array.from({ length: n }).forEach(() => {
      const key = roll('3DD3' as DiceNotation, { randomFn: random }).rolls[0]?.rolls.join('') ?? ''
      counts.set(key, (counts.get(key) ?? 0) + 1)
    })
    expect(counts.size).toBe(6)
    counts.forEach(c => expect(Math.abs(c / n - 1 / 6)).toBeLessThan(0.025))
  })

  test('[4.4#11] a modifier that rolls a draw die again takes its value from all of 1..N', () => {
    // 2DD2 draws [1, 2]; Reroll then asks for a value, which can repeat one already drawn.
    const seen = new Set<number>()
    const random = createSeededRandom(3)
    Array.from({ length: 200 }).forEach(() => {
      const r = roll('2DD2R{1}' as DiceNotation, { randomFn: random })
      r.rolls[0]?.rolls.forEach(v => seen.add(v))
      expect(r.rolls[0]?.rolls.every(v => v === 2)).toBe(true)
    })
    expect(seen).toEqual(new Set([2]))
  })
})

describe('4.5 Dice aliases', () => {
  test('[4.5.1#1] [4.5.1#2] [4.5.1#3] [4.6#5] d% is d100 and Nd% is Nd100', () => {
    expect(rolled('d%', [73]).pool).toEqual(rolled('d100', [73]).pool)
    expect(rolled('3d%', [1, 50, 100]).pool).toEqual(rolled('3d100', [1, 50, 100]).pool)
  })

  test('[4.5.2#1] [4.5.2#2] [4.6#6] dF is d{-1,0,1}', () => {
    expect(rolled('4dF', [-1, 0, 1, 1]).total).toBe(1)
    const counts = histogram('dF')
    expect([...counts.keys()].sort()).toEqual([-1, 0, 1])
  })

  test('[4.5.2#3] [4.6#7] dF.2 is d{-2,-1,0,1,2}', () => {
    expect(rolled('1dF.2', [-2]).total).toBe(-2)
    expect([...histogram('dF.2').keys()].sort()).toEqual([-1, -2, 0, 1, 2])
  })

  test('[4.5.2#4] [4.5.2#5] dF.1 is dF', () => {
    expect(rolled('2dF.1', [-1, 1]).pool).toEqual(rolled('2dF', [-1, 1]).pool)
    expect([...histogram('dF.1').keys()].sort()).toEqual([-1, 0, 1])
  })

  test('[4.5.2#6] 4dF totals lie in -4 to +4', () => {
    Array.from({ length: 300 }).forEach(() => {
      const { total } = rolledAtRandom('4dF')
      expect(total).toBeGreaterThanOrEqual(-4)
      expect(total).toBeLessThanOrEqual(4)
    })
  })

  test('[4.5.3#1] [4.5.3#2] [4.6#8] zN shows 0 to N-1', () => {
    expect([...histogram('z4').keys()].sort()).toEqual([0, 1, 2, 3])
    expect(rolled('z6', [0]).total).toBe(0)
  })

  test.each(['z0', 'z-1', 'z04'])('[4.5.3#3] zN needs a positive N: %s is rejected', n =>
    expectRejected(n)
  )
})

describe('4.6 Die type table', () => {
  test.each(['4dF+1', 'd%+5', '3DD6L', '3z6L', '2d{1,2,3}H', '2d{a,b}[label]'])(
    '[4.6#9] modifiers apply to every die type: %s is valid',
    n => expectAccepted(n)
  )

  test.each([
    '4dF!',
    '4dF!!',
    '4dF!p',
    '4dF!s{4}',
    '4dF!i',
    '4dF!r',
    '4dFW',
    'dF.2!',
    'z6!',
    'z6W',
    'd{1,2,3}!',
    'd{1,2,3}!!'
  ])('[4.6#15] an unconditioned max-face trigger is rejected off 1..N dice: %s', n =>
    expectRejected(n)
  )

  test.each(['4dF!{>0}', 'z6!{5}', 'd{1,2,3}!!{3}', '4dF!p{>0}'])(
    '[4.6#12] a conditional form is valid on any die: %s',
    n => expectAccepted(n)
  )

  test.each(['2d%', '3dF', '3z6', '3g6', '3DD6', '2d{a,b,c}'])(
    '[4.6#16] every die type takes a quantity: %s',
    n => expectAccepted(n)
  )
})
