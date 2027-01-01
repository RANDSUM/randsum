import { describe, expect, test } from 'bun:test'
import { roll } from '../../../src/roll'
import { expectAccepted, expectRejected, queue, rolled } from '../support'

/** The die values a pool shows, as numbers. */
const nums = (pool: readonly (number | string)[]): number[] => pool.map(Number)

describe('6.5.1 Stage 2 contract', () => {
  test('[6.5.1#2] [6.5.1#3] Stage 2 can roll further dice, and grow, shrink or keep the pool size', () => {
    expect(rolled('2d6!', [6, 1, 3]).pool).toHaveLength(3)
    expect(rolled('2d6L', [6, 1]).pool).toHaveLength(1)
    expect(rolled('2d6R{1}', [6, 1, 3]).pool).toHaveLength(2)
  })

  test('[6.5.1#4] [6.5.1#5] each die finishes its rolls before the next: 2d6!! on [6, 6] with [6, 2, 3] gives [14, 9]', () => {
    expect(rolled('2d6!!', [6, 6, 6, 2, 3]).pool).toEqual([14, 9])
  })

  test('[6.5.1#4] [6.5.1#5] 3d6R{1} on [1, 1, 3] with rerolls [1, 4, 5] gives [4, 5, 3]', () => {
    expect(rolled('3d6R{1}', [1, 1, 3, 1, 4, 5]).pool).toEqual([4, 5, 3])
  })

  test('[6.5.1#6] dice not removed keep their order, and new dice are appended', () => {
    expect(rolled('4d6!', [3, 6, 2, 5, 4]).pool).toEqual([3, 6, 2, 5, 4])
    expect(rolled('4d6H', [3, 6, 2, 5]).pool).toEqual([3, 2, 5])
  })

  test('[6.5.1#7] the earliest of tied dice is removed: 3d6L on [1, 5, 1] gives [5, 1]', () => {
    expect(rolled('3d6L', [1, 5, 1]).pool).toEqual([5, 1])
    expect(rolled('3d6H', [6, 5, 6]).pool).toEqual([5, 6])
    expect(rolled('3d6K2', [1, 5, 1]).pool).toEqual([5, 1])
  })
})

describe('6.5.2 Reroll', () => {
  test('[6.5.2#2] [6.5.2#4] R{...} rerolls a matching die, again while the new value matches', () => {
    expect(rolled('4d6R{1}', [1, 3, 5, 2, 4]).pool).toEqual([4, 3, 5, 2])
    expect(rolled('2d6R{<3}', [1, 5, 2, 1, 6]).pool).toEqual([6, 5])
  })

  test('[6.5.2#4] [9.3#1] [9.3#2] rerolling stops after 99 attempts and the value stands', () => {
    const random = queue(
      6,
      Array.from({ length: 100 }, () => 1)
    )
    const result = roll('1d6R{1}', { randomFn: random })
    expect(random.calls()).toBe(100)
    expect(result.rolls[0]?.rolls).toEqual([1])
  })

  test('[6.5.2#2] [6.5.2#5] R{...}N rerolls at most N dice, taken in pool order', () => {
    expect(rolled('4d6R{<3}1', [1, 2, 5, 6, 4]).pool).toEqual([4, 2, 5, 6])
    expect(rolled('4d6R{<3}2', [1, 2, 1, 6, 4, 5]).pool).toEqual([4, 5, 1, 6])
  })

  test.each(['4d6R{1}0', '4d6R{1}01'])(
    '[6.5.2#5] the trailing N is a positive integer: %s is rejected',
    n => expectRejected(n)
  )

  test('[6.5.2#6] Reroll Once rerolls each matching die once and the new value stands', () => {
    expect(rolled('2d6ro{1}', [1, 1, 1, 2]).pool).toEqual([1, 2])
  })

  test.each(['1d6R{7}', '1d6R{=7}', '1d6R{0}', '4dFR{2}', '3d6ro{9}', '1d6C{>7}R{7}'])(
    '[6.5.2#7] an exact reroll value that is not a face is rejected: %s',
    n => expectRejected(n)
  )

  test('[6.5.2#8] Reroll leaves the pool size unchanged', () => {
    expect(rolled('4d6R{<4}', [1, 2, 3, 1, 4, 5, 6, 4]).pool).toHaveLength(4)
  })
})

describe('6.5.3 Unique', () => {
  test('[6.5.3#2] [6.5.3#4] [6.5.3#9] U rerolls dice until no two share a value', () => {
    Array.from({ length: 200 }).forEach(() => {
      const pool = roll('5d6U').rolls[0]?.rolls ?? []
      expect(new Set(pool).size).toBe(5)
    })
  })

  test('[6.5.3#5] [6.5.3#6] [6.5.3#7] dice are examined in order against earlier dice only: 3d6U on [3, 3, 5] with [5, 4] gives [3, 5, 4]', () => {
    expect(rolled('3d6U', [3, 3, 5, 5, 4]).pool).toEqual([3, 5, 4])
    expect(rolled('3d6U', [3, 3, 5, 4]).pool).toEqual([3, 4, 5])
  })

  test('[6.5.3#8] [9.3#3] with no unique value within the limit, Unique signals an error', () => {
    const random = queue(
      6,
      Array.from({ length: 200 }, () => 3)
    )
    expect(() => roll('2d6U', { randomFn: random })).toThrow()
  })

  test('[6.5.3#2] [6.5.3#10] U{...} exempts the listed values, which can repeat', () => {
    expect(rolled('4d6U{1}', [1, 1, 3, 3, 2]).pool).toEqual([1, 1, 3, 2])
  })

  test('[6.5.3#11] a quantity above the distinct faces is rejected unless an exempt value is a face', () => {
    expectRejected('7d6U')
    expectRejected('4dFU')
    expectAccepted('7d6U{1}')
    expectRejected('7d6U{9}')
  })

  test('[6.5.3#12] a pool an explosion grows past the faces before Unique runs fails as well', () => {
    expect(() => roll('6d6!U', { randomFn: queue(6, [1, 2, 3, 4, 5, 1, 6]) })).not.toThrow()
    const random = queue(6, [6, 1, 2, 3, 4, 5, 2])
    expect(() => roll('6d6!U', { randomFn: random })).toThrow(
      /7 dice cannot all differ on a die of 6 faces/
    )
  })

  test('[6.5.3#13] Unique leaves the pool size unchanged', () => {
    expect(rolled('3d6U', [3, 3, 5, 4]).pool).toHaveLength(3)
  })
})

describe('6.5.4 Drop', () => {
  test('[6.5.4#2] [6.5.4#4] [6.5.4#5] L drops the lowest, LN the N lowest, H the highest, HN the N highest', () => {
    expect(rolled('4d6L', [3, 5, 2, 6]).pool).toEqual([3, 5, 6])
    expect(rolled('4d6L2', [3, 5, 2, 6]).pool).toEqual([5, 6])
    expect(rolled('4d6H', [3, 5, 2, 6]).pool).toEqual([3, 5, 2])
    expect(rolled('4d6H2', [3, 5, 2, 6]).pool).toEqual([3, 2])
  })

  test('[6.5.4#2] [6.5.4#6] D{...} drops the dice that match', () => {
    expect(rolled('4d6D{<3}', [1, 5, 2, 6]).pool).toEqual([5, 6])
  })

  test('[6.5.4#7] a conditional Drop comes before any positional one', () => {
    expectAccepted('4d6D{>5}H')
    expectRejected('4d6HD{>5}')
    expectRejected('4d6LD{1}')
    expectRejected('6d6KMD{1}')
    expect(rolled('4d6D{>5}H', [6, 5, 2, 1]).pool).toEqual([2, 1])
  })

  test('[6.5.4#8] a Keep and a conditional Drop run as written: 4d6K2D{3} on [1, 2, 3, 4] gives [4]', () => {
    expect(rolled('4d6K2D{3}', [1, 2, 3, 4]).pool).toEqual([4])
    expect(rolled('4d6D{3}K2', [1, 2, 3, 4]).pool).toEqual([2, 4])
  })

  test('[6.5.4#9] repeated positional drops add up: 4d6LL is 4d6L2', () => {
    expect(rolled('4d6LL', [3, 5, 2, 6]).pool).toEqual(rolled('4d6L2', [3, 5, 2, 6]).pool)
    expect(rolled('5d6LH', [3, 5, 2, 6, 1]).pool).toEqual([3, 5, 2])
  })

  test('[6.5.4#10] L0 and H0 drop nothing', () => {
    expect(rolled('3d6L0', [3, 5, 2]).pool).toEqual([3, 5, 2])
    expect(rolled('3d6H0', [3, 5, 2]).pool).toEqual([3, 5, 2])
  })

  test('[6.5.4#11] the dice that remain keep their order: 4d6L on [6, 1, 3, 2] gives [6, 3, 2]', () => {
    expect(rolled('4d6L', [6, 1, 3, 2]).pool).toEqual([6, 3, 2])
  })

  test('[6.5.4#12] Drop shrinks the pool', () => {
    expect(rolled('4d6L', [6, 1, 3, 2]).pool).toHaveLength(3)
  })

  test.each(['2d6L2', '1d6!L', '2d6LH', '3d6KM2', '1d6L', '2d6H2'])(
    '[6.5.4#13] positional drops must be fewer than the quantity written: %s is rejected',
    n => expectRejected(n)
  )

  test('[6.5.4#14] after a Keep, positional drops must be fewer than the dice kept', () => {
    expectRejected('2d20K1H')
    expectAccepted('2d20HK1')
    expectAccepted('4d6K2L')
    expectRejected('4d6K2L2')
  })

  test('[6.5.4#15] a conditional drop can empty the pool: 2d6D{>=1} has a total of 0', () => {
    const { pool, total } = rolled('2d6D{>=1}', [3, 4])
    expect(pool).toEqual([])
    expect(total).toBe(0)
  })
})

describe('6.5.6 Explode', () => {
  test('[6.5.6#2] [6.5.6#10] [6.5.6#8] each die on its maximum adds one die', () => {
    expect(rolled('4d6!', [6, 3, 5, 2, 4]).pool).toEqual([6, 3, 5, 2, 4])
    expect(rolled('4d6!', [3, 4, 2, 5]).pool).toEqual([3, 4, 2, 5])
    // Replace raises the 1 to 7, above the die's largest face: no explosion.
    expect(rolled('1d6V{1=7}!', [1]).pool).toEqual([7])
  })

  test('[6.5.6#5] [6.5.6#6] explosions chain: 4d6! on [6, 6, 1, 1] with [6, 2, 3] gives [6, 6, 1, 1, 6, 2, 3]', () => {
    expect(rolled('4d6!', [6, 6, 1, 1, 6, 2, 3]).pool).toEqual([6, 6, 1, 1, 6, 2, 3])
  })

  test('[6.5.6#5] [9.1#1] a chain stops after 1000 new dice per original die', () => {
    const result = roll('1d6!', { randomFn: () => 0.99 })
    expect(result.rolls[0]?.rolls).toHaveLength(1001)
  })

  test('[6.5.6#7] a conditional Explode triggers, and chains, on its condition', () => {
    expect(rolled('3d6!{>4}', [5, 2, 3, 6, 1]).pool).toEqual([5, 2, 3, 6, 1])
    expect(rolled('2d6!{1}', [1, 6, 1, 2]).pool).toEqual([1, 6, 1, 2])
  })
})

describe('6.5.7 Explode Sequence', () => {
  test('[6.5.7#2] [6.5.7#4] a die on its maximum rolls the first listed size and appends it', () => {
    expect(rolled('3d6!s{4,6,8}', [6, 2, 5, [3, 4]]).pool).toEqual([6, 2, 5, 3])
  })

  test('[6.5.7#5] a maximum on that die rolls the next size', () => {
    expect(rolled('1d6!s{4,8}', [6, [4, 4], [5, 8]]).pool).toEqual([6, 4, 5])
  })

  test('[6.5.7#6] [9.1#2] past the list, the last size repeats, up to the limit', () => {
    expect(rolled('1d6!s{4,8}', [6, [4, 4], [8, 8], [8, 8], [2, 8]]).pool).toEqual([6, 4, 8, 8, 2])
    const result = roll('1d6!s{8}', { randomFn: () => 0.99 })
    expect(result.rolls[0]?.rolls.length).toBeLessThanOrEqual(1 + 1 + 1000)
  })

  test.each(['4d6!s{0}', '4d6!s{}', '4d6!s{4,0}', '4d6!s{-4}', '4d6!s{04}'])(
    '[6.5.7#7] every size is a positive integer: %s is rejected',
    n => expectRejected(n)
  )

  test('[6.5.7#8] Explode Sequence grows the pool', () => {
    expect(rolled('1d6!s{4}', [6, [1, 4]]).pool).toHaveLength(2)
  })
})

describe('6.5.8 Compound', () => {
  test('[6.5.8#2] [6.5.8#4] [6.5.8#5] further rolls add to the triggering die, past its maximum face', () => {
    expect(rolled('2d6!!', [6, 3, 4]).pool).toEqual([10, 3])
  })

  test('[6.5.8#6] [6.5.8#7] bare !! keeps adding while the added roll is a maximum: [6, 1] with [6, 6, 2] gives [20, 1]', () => {
    expect(rolled('2d6!!', [6, 1, 6, 6, 2]).pool).toEqual([20, 1])
    expect(rolled('2d6!!0', [6, 1, 6, 6, 2]).pool).toEqual([20, 1])
  })

  test('[6.5.8#6] !!N adds at most N rolls', () => {
    expect(rolled('2d6!!1', [6, 1, 6]).pool).toEqual([12, 1])
    expect(rolled('2d6!!2', [6, 1, 6, 6]).pool).toEqual([18, 1])
  })

  test('[6.5.8#6] [9.1#2] unlimited Compound stops after 1000 added rolls', () => {
    const result = roll('1d6!!', { randomFn: () => 0.99 })
    expect(result.rolls[0]?.rolls).toEqual([6 * 1001])
  })

  test('[6.5.8#8] a conditional Compound triggers and continues on its condition', () => {
    expect(rolled('2d6!!{>4}', [5, 1, 6, 2]).pool).toEqual([13, 1])
  })

  test('[6.5.8#9] a depth and a condition do not combine: !!2{>4} is rejected', () => {
    expectRejected('4d6!!2{>4}')
  })

  test('[6.5.8#10] Compound preserves the pool size', () => {
    expect(rolled('3d6!!', [6, 6, 1, 2, 3]).pool).toHaveLength(3)
  })
})

describe('6.5.9 Penetrate', () => {
  test('[6.5.9#2] [6.5.9#4] each added roll counts one less, so an added 1 adds nothing', () => {
    expect(rolled('2d6!p', [6, 3, 4]).pool).toEqual([9, 3])
    expect(rolled('1d6!p', [6, 1]).pool).toEqual([6])
  })

  test('[6.5.9#5] the added roll before subtraction decides whether the chain continues', () => {
    // The added 6 counts 5 and continues; the 2 counts 1 and stops.
    expect(rolled('1d6!p', [6, 6, 2]).pool).toEqual([12])
  })

  test('[6.5.9#6] [6.5.9#7] bare !p and !p0 continue while the roll is a maximum; [6, 1] with [6, 6, 1] gives [16, 1]', () => {
    expect(rolled('2d6!p', [6, 1, 6, 6, 1]).pool).toEqual([16, 1])
    expect(rolled('2d6!p0', [6, 1, 6, 6, 1]).pool).toEqual([16, 1])
  })

  test('[6.5.9#6] !pN adds at most N rolls', () => {
    expect(rolled('1d6!p1', [6, 6]).pool).toEqual([11])
  })

  test('[6.5.9#6] [9.1#2] unlimited Penetrate stops after 1000 added rolls', () => {
    const result = roll('1d6!p', { randomFn: () => 0.99 })
    expect(result.rolls[0]?.rolls).toEqual([6 + 5 * 1000])
  })

  test('[6.5.9#8] a conditional Penetrate triggers and continues on its condition', () => {
    expect(rolled('2d6!p{>4}', [5, 1, 6, 2]).pool).toEqual([11, 1])
  })

  test('[6.5.9#9] a depth and a condition do not combine: !p2{>4} is rejected', () => {
    expectRejected('4d6!p2{>4}')
  })

  test('[6.5.9#10] Penetrate preserves the pool size', () => {
    expect(rolled('3d6!p', [6, 6, 1, 2, 3]).pool).toHaveLength(3)
  })
})

describe('6.5.10 Wild Die', () => {
  test('[6.5.10#4] Wild Die is written before any Drop or Keep', () => {
    expectRejected('5d6LW')
    expectRejected('5d6KW')
    expectAccepted('5d6WL')
  })

  test('[6.5.10#5] Wild Die reads the last die of the pool where it is written', () => {
    // Explode first appends a 1, which is then the wild die: it and the 6 are dropped.
    expect(rolled('2d6!W', [6, 2, 1]).pool).toEqual([2])
  })

  test('[6.5.10#2] [6.5.10#14] [6.5.10#7] on a maximum the wild die compounds while it rolls the maximum', () => {
    expect(rolled('3d6W', [3, 4, 6, 6, 2]).pool).toEqual([3, 4, 14])
  })

  test('[6.5.10#14] a one-face wild die is on its maximum, so it compounds', () => {
    const result = roll('1d1W')
    expect(result.rolls[0]?.rolls).toEqual([1001])
  })

  test('[6.5.4#17] a positional Drop of more dice than remain removes every die: 4d6D{1}L3 on [1, 1, 3, 4]', () => {
    expect(rolled('4d6D{1}L3', [1, 1, 3, 4]).pool).toEqual([])
  })

  test('[6.5.10#7] [9.1#3] the wild die stops compounding after 1000 added rolls', () => {
    const result = roll('1d6W', { randomFn: () => 0.99 })
    expect(result.rolls[0]?.rolls).toEqual([6 * 1001])
  })

  test('[6.5.10#8] [6.5.10#9] on a 1 the wild die and the highest other die are dropped', () => {
    expect(rolled('3d6W', [3, 5, 1]).pool).toEqual([3])
    expect(rolled('1d6W', [1]).pool).toEqual([])
  })

  test('[6.5.10#10] [6.5.10#11] any other value changes nothing', () => {
    expect(rolled('3d6W', [3, 5, 4]).pool).toEqual([3, 5, 4])
  })

  test('[6.5.10#12] the pool is preserved on a maximum, shrinks by 2 (or 1 alone) on a 1, and is unchanged otherwise', () => {
    expect(nums(rolled('3d6W', [3, 5, 6, 2]).pool)).toHaveLength(3)
    expect(rolled('3d6W', [3, 5, 1]).pool).toHaveLength(1)
    expect(rolled('1d6W', [1]).pool).toHaveLength(0)
    expect(rolled('3d6W', [3, 5, 2]).pool).toHaveLength(3)
  })
})
