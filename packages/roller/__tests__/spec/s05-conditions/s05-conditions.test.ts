import { describe, expect, test } from 'bun:test'
import { expectAccepted, expectRejected, rolled } from '../support'

describe('5 Condition expressions', () => {
  test.each([
    ['4d6C{>4}', [6, 1, 5, 2], [4, 1, 4, 2]],
    ['4d6D{>4}', [6, 1, 5, 2], [1, 2]],
    ['4d6R{>4}', [6, 1, 5, 2, 3, 2], [3, 1, 2, 2]],
    ['4d6#{>4}', [6, 1, 5, 2], [6, 1, 5, 2]],
    ['2d6!{>4}', [5, 1, 2], [5, 1, 2]],
    ['2d6!!{>4}', [5, 1, 2], [7, 1]],
    ['2d6!p{>4}', [5, 1, 2], [6, 1]]
  ] as const)(
    '[5#1] the condition sub-grammar serves Cap, Drop, Reroll, Count and the conditional explosions: %s',
    (notation, values, pool) => {
      expect(rolled(notation, values).pool).toEqual(pool)
    }
  )

  test('[5#2] Replace takes a single condition as the left side of a rule', () => {
    expect(rolled('4d6V{>4=6}', [5, 1, 6, 2]).pool).toEqual([6, 1, 6, 2])
    expectRejected('4d6V{>4,<2=6}')
  })
})

describe('5.1 Operator syntax', () => {
  test.each([
    ['[5.1#3] >N is greater than N', '6d6D{>5}', [6]],
    ['[5.1#4] <N is less than N', '6d6D{<3}', [1, 2]],
    ['[5.1#5] >=N is greater than or equal to N', '6d6D{>=5}', [5, 6]],
    ['[5.1#6] <=N is less than or equal to N', '6d6D{<=2}', [1, 2]],
    ['[5.1#7] =N is exactly N', '6d6D{=4}', [4]],
    ['[5.1#8] a bare N means what its modifier says (Drop: exactly N)', '6d6D{4}', [4]]
  ] as const)('%s', (_, notation, dropped) => {
    const { pool } = rolled(notation, [1, 2, 3, 4, 5, 6])
    expect(pool).toEqual(
      [1, 2, 3, 4, 5, 6].filter(v => !(dropped as readonly number[]).includes(v))
    )
  })

  test('[5.1#1] a condition is an optional operator and a non-negative integer', () => {
    expectAccepted('4d6D{0}')
    expectAccepted('4d6D{>=0}')
    expectRejected('4d6D{>}')
    expectRejected('4d6D{>=1.5}')
    expectRejected('4d6D{=>3}')
  })

  test('[5.1#2] negative operands are not part of this version; on a Fate die, <0 matches -1', () => {
    expectRejected('4dFD{=-1}')
    expectRejected('4dF#{-1}')
    expect(rolled('4dF#{<0}', [-1, 0, 1, -1]).total).toBe(2)
  })
})

describe('5.2 Condition lists', () => {
  test('[5.2#1] [5.2#2] [5.2#4] [5.2#5] a list holds several conditions, and a value matches any of them', () => {
    expect(rolled('6d10D{>=7,<3}', [7, 2, 5, 3, 9, 1]).pool).toEqual([5, 3])
    expect(rolled('6d6D{>=5,<=2}', [1, 2, 3, 4, 5, 6]).pool).toEqual([3, 4])
  })

  test("[5.2#3] bare integers in a list take the modifier's meaning: D{1,6} drops 1s and 6s", () => {
    expect(rolled('4d6D{1,6}', [1, 6, 3, 6]).pool).toEqual([3])
  })

  test('[5.2#5] Count in deduct mode is the exception: lower matches subtract', () => {
    expect(rolled('5d10#{>=7,<=2}', [8, 1, 10, 7, 2]).total).toBe(1)
  })

  test('[5.2#6] conditions sharing an operator are alternatives: {>2,>4} matches every value above 2', () => {
    expect(rolled('4d6D{>4,>2}', [1, 2, 5, 6]).pool).toEqual([1, 2])
    expect(rolled('4d6D{>4,>2}', [3, 4, 1, 2]).pool).toEqual([1, 2])
  })
})

describe('5.3 Bare integers by modifier', () => {
  test('[5.3#1] [5.3#2] Cap: a bare N is an upper bound, as >N', () => {
    expect(rolled('4d6C{4}', [6, 1, 5, 4]).pool).toEqual(rolled('4d6C{>4}', [6, 1, 5, 4]).pool)
    expect(rolled('4d6C{4}', [6, 1, 5, 4]).pool).toEqual([4, 1, 4, 4])
  })

  test('[5.3#3] Drop: a bare N is =N', () => {
    expect(rolled('4d6D{3}', [3, 1, 3, 4]).pool).toEqual(rolled('4d6D{=3}', [3, 1, 3, 4]).pool)
  })

  test('[5.3#4] Reroll: a bare N is =N', () => {
    expect(rolled('3d6R{1}', [1, 2, 3, 4]).pool).toEqual(rolled('3d6R{=1}', [1, 2, 3, 4]).pool)
    expect(rolled('3d6R{1}', [1, 2, 3, 4]).pool).toEqual([4, 2, 3])
  })

  test('[5.3#5] Count: a bare N is =N', () => {
    expect(rolled('4d6#{6}', [6, 6, 5, 1]).total).toBe(2)
    expect(rolled('4d6#{=6}', [6, 6, 5, 1]).total).toBe(2)
  })

  test('[5.3#6] conditional Explode, Compound and Penetrate: a bare N is =N', () => {
    expect(rolled('2d6!{5}', [5, 6, 2]).pool).toEqual([5, 6, 2])
    expect(rolled('2d6!!{5}', [5, 6, 2]).pool).toEqual([7, 6])
    expect(rolled('2d6!p{5}', [5, 6, 2]).pool).toEqual([6, 6])
  })
})
