import { describe, expect, test } from 'bun:test'
import { RollError } from '../../../src/errors'
import { expectAccepted, expectRejected, expectSameRoll, rolled } from '../support'

describe('8.7 Arithmetic expressions', () => {
  test('[5.3#1] [5.3#2] [2#17] [8.1#9] a notation is arithmetic over die expressions, numbers, parentheses and pool groups', () => {
    expect(rolled('1d20+5', [10]).total).toBe(15)
    expect(rolled('(1d20+5)*2', [10]).total).toBe(30)
    expect(
      rolled('{1d6,1d8}K+1d4', [
        [3, 6],
        [5, 8],
        [2, 4]
      ]).total
    ).toBe(7)
  })

  test('[5.3#3] [5.3#4] [5.3#5] [5.3#6] [5.3#7] [A#39] the operators and their precedence', () => {
    // + and -, then * // %, then a unary sign; equal precedence left to right.
    expect(rolled('2d6+3*2', [3, 4]).total).toBe(13)
    expect(rolled('2d6-3+2', [3, 4]).total).toBe(6)
    expect(rolled('2d6*3//2', [3, 4]).total).toBe(10)
    expect(rolled('2d6//2*3', [3, 4]).total).toBe(9)
    expect(
      rolled('2d6-1d6%4', [
        [3, 6],
        [4, 6],
        [5, 6]
      ]).total
    ).toBe(6)
    expect(rolled('-1d6*2', [4]).total).toBe(-8)
  })

  test('[5.3#9] [5.2#8] parentheses group: (1d8+4)*2 on [5] is 18, where 1d8+4*2 is 13', () => {
    expect(rolled('(1d8+4)*2', [5]).total).toBe(18)
    expect(rolled('1d8+4*2', [5]).total).toBe(13)
  })

  test('[5.3#21] an operand may come first, and numbers stand on either side', () => {
    expect(rolled('2*1d6', [4]).total).toBe(8)
    expect(rolled('3+1d6', [4]).total).toBe(7)
    expect(
      rolled('1d6*1d4', [
        [3, 6],
        [2, 4]
      ]).total
    ).toBe(6)
  })

  test.each(['2*3', '(5)', '5', '1+2'])(
    '[5.3#22] a notation holds at least one die: %s is rejected',
    n => expectRejected(n)
  )

  test.each(['(1d6+2', '1d6+2)', '1d20+()', '()', '((1d6)'])(
    '[5.3#23] parentheses balance and are not empty: %s is rejected',
    n => expectRejected(n)
  )

  test('[5.3#24] a modifier does not follow a closing parenthesis', () => {
    expectRejected('(1d6)L')
    expectRejected('(4d6)!')
    expect(rolled('(4d6L)', [1, 2, 3, 4]).total).toBe(9)
  })

  test('[5.3#25] two operators are never adjacent, but a sign may open a parenthesis', () => {
    ;['1d6+-2', '1d6*-2', '1d6++1d8', '1d6*+1d8', '1d6-+2'].forEach(expectRejected)
    expect(rolled('1d6*(-2)', [4]).total).toBe(-8)
    expect(rolled('1d6-2', [4]).total).toBe(2)
  })

  test(' [4.4#22][4.4#23] RDN has no fractional division: / is rejected', () => {
    expectRejected('1d20/2')
    expectRejected('1d20/(2)')
    expect(rolled('1d20//2', [15]).total).toBe(7)
  })

  test('[5.3#28][5.4#11]   [10.4#3] [10.4#4] a divisor written as 0 is rejected; one that evaluates to 0 errs during evaluation', () => {
    expectRejected('1d6//0')
    expectRejected('1d6%0')
    expect(() =>
      rolled('1d6//(1d2-1)', [
        [4, 6],
        [1, 2]
      ])
    ).toThrow(RollError)
    expect(() =>
      rolled('1d6%(1d2-1)', [
        [4, 6],
        [1, 2]
      ])
    ).toThrow(RollError)
    expect(
      rolled('1d6//(1d2-1)', [
        [4, 6],
        [2, 2]
      ]).total
    ).toBe(4)
  })
})

describe('8.10 Pool groups', () => {
  test('[5.5#1] [5.5#2] [5.5#3] [2#20] a pool group: members in braces, their totals a pool, summed with no modifier', () => {
    expect(
      rolled('{1d6,1d8}', [
        [3, 6],
        [5, 8]
      ]).total
    ).toBe(8)
    expect(rolled('{1d6}', [[3, 6]]).total).toBe(3)
    expect(rolled('{1d6+2,5}', [[3, 6]]).total).toBe(10)
    expect(
      rolled('{2d6,1d8}', [
        [1, 6],
        [2, 6],
        [5, 8]
      ]).pools
    ).toEqual([[1, 2], [5]])
  })

  test('[5.5#4] a pool group is an operand', () => {
    expect(
      rolled('{1d20,1d20}kl+5', [
        [15, 20],
        [7, 20]
      ]).total
    ).toBe(12)
    expect(
      rolled('2*{1d6,1d6}K', [
        [3, 6],
        [5, 6]
      ]).total
    ).toBe(10)
  })

  test('[5.5#5] [5.5#8] [5.5#15] Keep and Drop keep the sum of the members kept', () => {
    const d6 = (v: number): [number, number] => [v, 6]
    const d8 = (v: number): [number, number] => [v, 8]
    expect(rolled('{4d6,3d8}kh', [d6(6), d6(2), d6(2), d6(1), d8(3), d8(4), d8(5)]).total).toBe(12)
    expect(rolled('{1d6,1d8,1d10}L', [d6(2), d8(5), [9, 10]]).total).toBe(14)
    expect(rolled('{1d6,1d8,1d10}H2', [d6(2), d8(5), [9, 10]]).total).toBe(2)
    expect(rolled('{1d6,1d8}dl', [d6(2), d8(5)]).total).toBe(5)
    expect(rolled('{1d6,1d8,1d4}K2', [d6(2), d8(5), [3, 4]]).total).toBe(8)
  })

  test('[5.5#9] Keep or Drop N is at least 1 and at most the members', () => {
    expectRejected('{1d6,1d8}K3')
    expectRejected('{1d6,1d8}K0')
    expectRejected('{1d6,1d8}L2')
    expectRejected('{1d6,1d8}L0')
    expectAccepted('{1d6,1d8}K2')
    expectAccepted('{1d6,1d8}L')
  })

  test('[5.5#10] Section 6.9 holds on a group: Keep twice, and split repeats, are rejected', () => {
    expectRejected('{1d6,1d8,1d4}K2K1')
    expectRejected('{1d6,1d8,1d4}LK2L')
  })

  test('[5.5#11] [5.5#16] where two members tie, the earlier is dropped first', () => {
    expect(rolled('{1d6+2,5}K', [[3, 6]]).total).toBe(5)
    expect(rolled('{1d6+2,5}K', [[1, 6]]).total).toBe(5)
    expect(rolled('{1d6+2,5}kl', [[1, 6]]).total).toBe(3)
  })

  test('[5.5#12] [5.5#17] Count counts the members whose totals match', () => {
    const d = (v: number): [number, number] => [v, 6]
    const nine = [d(1), d(2), d(3), d(4), d(5), d(6), d(3), d(3), d(3)]
    expect(rolled('{3d6,3d6,3d6}#{>=10}', nine).total).toBe(1)
    expectSameRoll('{3d6,3d6,3d6}cs>=10', '{3d6,3d6,3d6}#{>=10}', nine)
    expectSameRoll('{3d6,3d6,3d6}>=10', '{3d6,3d6,3d6}#{>=10}', nine)
    expect(rolled('{1d6,1d6}cf<3', [d(1), d(5)]).total).toBe(1)
  })

  test('[5.5#13] [5.5#14] a count needs a target, and nothing follows it', () => {
    expectRejected('{1d6,1d8}cs')
    expectRejected('{1d6,1d8}#{>3}K')
    expectAccepted('{1d6,1d8}K#{>3}')
  })

  test.each(['{1d6,1d8}!', '{1d6,1d8}KM', '{1d6,1d8}U', '{1d6,1d8}R{1}', '{1d6,1d8}S{3}', '{}'])(
    '[5.5#18] any other modifier after a group, and an empty group, are rejected: %s',
    n => expectRejected(n)
  )

  test("[5.5#19] a member's modifiers are written inside the braces", () => {
    const d6 = (v: number): [number, number] => [v, 6]
    expect(rolled('{4d6L,2d6}K', [d6(1), d6(2), d6(3), d6(4), d6(6), d6(5)]).total).toBe(11)
    expect(rolled('{4d6,2d6}LK', [d6(1), d6(2), d6(3), d6(4), d6(6), d6(5)]).total).toBe(11)
  })
})
