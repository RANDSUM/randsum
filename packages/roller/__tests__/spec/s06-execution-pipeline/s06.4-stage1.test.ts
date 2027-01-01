import { describe, expect, test } from 'bun:test'
import { roll } from '../../../src/roll'
import type { DiceNotation } from '../../../src'
import { expectAccepted, expectRejected, queue, rolled } from '../support'

describe('6.4.1 Stage 1 contract', () => {
  test.each(['4d6C{>4,<2}', '4d6V{1=6,>4=2}'])(
    '[6.4.1#1] [6.4.1#2] [6.4.1#4] %s draws no random number and keeps the pool size',
    notation => {
      const random = queue(6, [6, 1, 5, 2])
      const result = roll(notation as DiceNotation, { randomFn: random })
      expect(random.calls()).toBe(4)
      expect(result.rolls[0]?.rolls).toHaveLength(4)
    }
  )

  test.each(['4d6C{>4,<2}', '4d6V{1=6,>4=2}'])(
    '[6.4.1#3] %s is a pure function of the pool and options',
    notation => {
      const a = rolled(notation, [6, 1, 5, 2]).pool
      const b = rolled(notation, [6, 1, 5, 2]).pool
      expect(a).toEqual(b)
    }
  )
})

describe('6.4.2 Cap', () => {
  test('[6.4.2#12] bounds that cross follow the same order: 4d6C{<5,>2} gives four 5s', () => {
    expect(rolled('4d6C{<5,>2}', [1, 3, 4, 6]).pool).toEqual([5, 5, 5, 5])
  })

  test('[6.4.2#2] [6.4.2#4] C{condition-list} clamps each die to its bounds', () => {
    expect(rolled('4d6C{5}', [6, 3, 5, 6]).pool).toEqual([5, 3, 5, 5])
  })

  test.each([
    ['4d6C{>4}', [4, 1, 4, 4]],
    ['4d6C{>=4}', [4, 1, 4, 4]],
    ['4d6C{=4}', [4, 1, 4, 4]],
    ['4d6C{4}', [4, 1, 4, 4]]
  ] as const)(
    '[6.4.2#5] [6.4.2#6] %s is an upper bound: a die above 4 becomes 4',
    (notation, pool) => {
      expect(rolled(notation, [6, 1, 5, 4]).pool).toEqual(pool)
    }
  )

  test.each([
    ['4d6C{<3}', [6, 3, 5, 3]],
    ['4d6C{<=3}', [6, 3, 5, 3]]
  ] as const)(
    '[6.4.2#5] [6.4.2#7] %s is a lower bound: a die below 3 becomes 3',
    (notation, pool) => {
      expect(rolled(notation, [6, 1, 5, 2]).pool).toEqual(pool)
    }
  )

  test('[6.4.2#8] [6.4.2#9] upper bounds apply first: 4d6C{>5,<2} on [6, 1, 3, 2] gives [5, 2, 3, 2]', () => {
    expect(rolled('4d6C{>5,<2}', [6, 1, 3, 2]).pool).toEqual([5, 2, 3, 2])
    // Crossed bounds show the order: the upper bound 2 applies, then the lower bound 4.
    expect(rolled('2d6C{<4,>2}', [6, 1]).pool).toEqual([4, 4])
  })

  test('[6.4.2#10] Cap leaves the pool size unchanged', () => {
    expect(rolled('5d6C{>3}', [6, 1, 5, 2, 4]).pool).toHaveLength(5)
  })
})

describe('6.4.3 Replace', () => {
  test('[6.4.3#2] [6.4.3#4] V{from=to} replaces a value, or the values a condition matches', () => {
    expect(rolled('4d6V{1=6,3=5}', [1, 3, 4, 1]).pool).toEqual([6, 5, 4, 6])
    expect(rolled('4d6V{>4=6}', [5, 3, 4, 1]).pool).toEqual([6, 3, 4, 1])
    expect(rolled('4d6V{>=4=6}', [5, 3, 4, 1]).pool).toEqual([6, 3, 6, 1])
    expect(rolled('4d6V{<2=6}', [5, 3, 4, 1]).pool).toEqual([5, 3, 4, 6])
    expect(rolled('4d6V{<=3=1}', [5, 3, 4, 1]).pool).toEqual([5, 1, 4, 1])
  })

  test.each(['4d6V{=4=6}', '4d6V{1=-6}', '4d6V{-1=6}', '4d6V{1}', '4d6V{>4,<2=6}', '4d6V{1=2.5}'])(
    '[6.4.3#2] from is a non-negative integer or one >, >=, < or <= condition, and to a non-negative integer: %s is rejected',
    n => expectRejected(n)
  )

  test('[6.4.3#5] rules apply in written order, so a later rule can replace an earlier result', () => {
    expect(rolled('3d6V{1=2,2=3}', [1, 2, 3]).pool).toEqual([3, 3, 3])
    expect(rolled('3d6V{2=3,1=2}', [1, 2, 3]).pool).toEqual([2, 3, 3])
  })

  test('[6.4.3#6] Replace leaves the pool size unchanged', () => {
    expect(rolled('4d6V{1=6}', [1, 1, 1, 1]).pool).toHaveLength(4)
    expectAccepted('4d6V{1=0}')
  })
})
