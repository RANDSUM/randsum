import { describe, expect, test } from 'bun:test'
import { expectRejected, expectSameRoll, rolled } from '../support'

describe('4.5.4 Coin', () => {
  test('[4.5.4#1] [4.5.4#2] [4.6#14] a coin is an alias of d{0,1}: tails 0, heads 1, so Ndc totals the heads', () => {
    expect(rolled('4dc', [1, 0, 1, 1]).total).toBe(3)
    expect(rolled('4dc', [1, 0, 1, 1]).pool).toEqual([1, 0, 1, 1])
    expect(rolled('4d{0,1}', [2, 1, 2, 2]).total).toBe(3)
  })

  test('[4.5.4#3] 4dc flips four coins', () => {
    expect(rolled('4dc', [0, 0, 1, 0]).pool).toHaveLength(4)
  })

  test('[4.5.4#8] [4.5.4#5] a call counts the coins showing N: c1 heads, c0 tails, c alone is c1, as Count #{=N}', () => {
    expect(rolled('4dcc1', [1, 0, 1, 1]).total).toBe(3)
    expect(rolled('4dcc0', [1, 0, 1, 1]).total).toBe(1)
    expectSameRoll('4dcc', '4dcc1', [1, 0, 1, 1])
    expectSameRoll('4dcc0', '4dc#{=0}', [1, 0, 1, 1])
    expectRejected('4dcc1#{=0}')
    expect(rolled('4dcc2', [1, 0, 1, 1]).total).toBe(0)
  })

  test('[4.5.4#6] a call on any other die is rejected: 1d6c1', () => {
    expectRejected('1d6c1')
    expectRejected('4dFc')
  })

  test('[4.5.4#7] a coin takes no unconditioned explosion: 2dc! is an error', () => {
    expectRejected('2dc!')
    expectRejected('2dc!o')
  })
})
