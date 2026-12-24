import { describe, expect, test } from 'bun:test'
import { notationToOptions } from '../../../src/core/notation'
import { expectAccepted, expectRejected, expectSameRoll, rolled } from '../support'

describe('6.5.11 Explode Once', () => {
  test('[6.5.11#2] written !o or !o{condition-list}', () => {
    expect(notationToOptions('4d6!o')[0]?.modifiers).toEqual({ explodeOnce: true })
    expect(notationToOptions('4d6!o{>4}')[0]?.modifiers).toEqual({
      explodeOnce: { greaterThan: 4 }
    })
  })

  test('[6.5.11#4] [6.5.11#5] [6.5.11#6] each max or matching die adds one die, in pool order, and new dice never explode', () => {
    expect(rolled('4d6!o', [6, 2, 6, 3, 6, 1]).pool).toEqual([6, 2, 6, 3, 6, 1])
    expect(rolled('4d6!o{>4}', [5, 2, 6, 3, 6, 6]).pool).toEqual([5, 2, 6, 3, 6, 6])
  })

  test('[6.5.11#7] the pool grows by one die per triggering die', () => {
    expect(rolled('4d6!o', [6, 6, 6, 6, 1, 1, 1, 1]).pool).toHaveLength(8)
    expect(rolled('4d6!o', [1, 2, 3, 4]).pool).toHaveLength(4)
  })
})

describe('6.5.12 Explode Limit', () => {
  test('[6.5.12#2] written !N or !N{condition-list}', () => {
    expect(notationToOptions('4d6!2')[0]?.modifiers).toEqual({ explodeLimit: { limit: 2 } })
    expect(notationToOptions('4d6!3{>4}')[0]?.modifiers).toEqual({
      explodeLimit: { limit: 3, on: { greaterThan: 4 } }
    })
  })

  test('[6.5.12#4] [6.5.12#5] [6.5.12#6] explodes with chains, one die finished before the next, until N new dice join', () => {
    expect(rolled('4d6!2', [6, 6, 6, 1, 6, 6]).pool).toEqual([6, 6, 6, 1, 6, 6])
    expect(rolled('4d6!3', [6, 2, 6, 1, 1, 6, 6]).pool).toEqual([6, 2, 6, 1, 1, 6, 6])
    expect(rolled('4d6!3{>4}', [5, 2, 1, 1, 5, 1]).pool).toEqual([5, 2, 1, 1, 5, 1])
  })

  test('[6.5.12#7] N is a positive integer: 4d6!0 is an error', () => {
    expectRejected('4d6!0')
    expectRejected('4d6!02')
  })

  test('[6.5.12#8] the per-die safety limit of Section 9.1 still applies', () => {
    expect(rolled('1d6!2000', Array(1001).fill(6)).pool).toHaveLength(1001)
  })

  test('[6.5.12#9] the pool grows by at most N dice', () => {
    expect(rolled('4d6!2', [6, 6, 6, 6, 6, 6]).pool).toHaveLength(6)
  })
})

describe('6.6.7 Subtract Failures', () => {
  test('[6.6.7#2] written sf{condition-list}', () => {
    expect(notationToOptions('3d6sf{<3}')[0]?.modifiers).toEqual({
      subtractFailures: { lessThan: 3 }
    })
  })

  test('[6.6.7#4] [6.6.7#5] [6.6.7#6] [6.6.7#8] failures count as their negative value; the pool keeps its values', () => {
    const { pool, total } = rolled('3d6sf{<3}', [1, 4, 6])
    expect(total).toBe(9)
    expect(pool).toEqual([1, 4, 6])
  })

  test('[6.6.7#7] it is a Count-family modifier: one per die expression', () => {
    expectRejected('3d6sf{<3}#{>4}')
    expectRejected('3d6S{5}sf{1}')
  })
})

describe('6.6.8 Deduct Failures', () => {
  test('[6.6.8#2] written df{condition-list}', () => {
    expect(notationToOptions('4d6df{=1}')[0]?.modifiers).toEqual({
      deductFailures: { exact: [1] }
    })
  })

  test('[6.6.8#4] [6.6.8#5] [6.6.8#7] failures count as -1; the pool keeps its values', () => {
    const { pool, total } = rolled('4d6df{=1}', [6, 6, 1, 3])
    expect(total).toBe(14)
    expect(pool).toEqual([6, 6, 1, 3])
  })

  test('[6.6.8#6] it is a Count-family modifier: one per die expression', () => {
    expectRejected('4d6df{=1}#{>4}')
    expectRejected('4d6df{=1}sf{2}')
  })
})

describe('6.6.9 Margin Below', () => {
  test('[6.6.9#2] [6.6.9#6] written ms{<N} or ms{<=N}, the same modifier', () => {
    expect(notationToOptions('1d20ms{<15}')[0]?.modifiers).toEqual({ marginBelow: 15 })
    expectSameRoll('1d20ms{<15}', '1d20ms{<=15}', [10])
  })

  test('[6.6.9#4] [6.6.9#5] [6.6.9#8] the total becomes N less the total; the pool is unchanged', () => {
    const { pool, total } = rolled('1d20ms{<15}', [10])
    expect(total).toBe(5)
    expect(pool).toEqual([10])
    expect(rolled('1d20ms{<15}', [18]).total).toBe(-3)
  })

  test('[6.6.9#7] it is written where Margin of Success may be', () => {
    expectAccepted('4d6ms{<20}L')
    expectAccepted('4d6Lms{<20}+1')
    expectRejected('4d6+1ms{<20}')
    expectRejected('4d6ms{<20}#{>3}')
  })
})
