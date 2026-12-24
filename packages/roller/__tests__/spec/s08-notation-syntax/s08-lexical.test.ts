import { describe, expect, test } from 'bun:test'
import { roll } from '../../../src/roll'
import type { DiceNotation } from '../../../src'
import { expectAccepted, expectRejected, expectSameRoll, rolled } from '../support'

describe('8 Characters and encoding', () => {
  test('[8#3] [8#4] [8#5] [12#3] a lone UTF-16 surrogate is not a scalar value and is rejected', () => {
    expectRejected('2d6[a\uD800b]')
    expectRejected('2d6[\uDC00]')
    expectRejected('d{a,\uD83D}')
    expectAccepted('2d6[🐉]')
  })

  test.each(['4d6Ｌ', '４d6', '4d6\u212A', '2d6＋3', '4d6ⅼ'])(
    '[8#6] [12#1] [12#2] [12#7] [12#8] a character outside the ASCII tokens is rejected outside text: %s',
    n => expectRejected(n)
  )

  test.each(['2d6[é]', '2d6[火]', 'd{é,火}', '2d6[\u202Eabc\u202C]', '2d6[a\u00A0b]'])(
    '[8#7] annotation and face text are drawn from the Unicode Assignables: %s is valid',
    n => expectAccepted(n)
  )

  test.each([
    '2d6[a\u0000b]',
    '2d6[a\u001Fb]',
    '2d6[a\u007Fb]',
    '2d6[a\u0085b]',
    '2d6[a\u009Fb]',
    '2d6[a\u2028b]',
    '2d6[a\u2029b]',
    '2d6[\uFDD0]',
    '2d6[\uFDEF]',
    '2d6[\uFFFE]',
    '2d6[\uFFFF]',
    '2d6[\u{1FFFE}]',
    '2d6[\u{10FFFF}]',
    'd{a\u0007,b}',
    'd{a,\uFFFF}'
  ])('[8#8] [13.3#6] control characters, separators and noncharacters are rejected in text', n =>
    expectRejected(n)
  )

  test('[8#9] the space is the one whitespace character text may hold', () => {
    expectAccepted('2d6[fire damage]')
    expectRejected('2d6[fire\tdamage]')
    expectRejected('2d6[fire\ndamage]')
  })

  test('[8#10] annotation text holds no ], and a face no , or }', () => {
    expectRejected('2d6[a]b]')
    expect(rolled('d{a,b}', [2]).pool).toEqual(['b'])
    expectRejected('d{a}b}')
  })
})

describe('8.1 Case insensitivity', () => {
  test('[8.1#1] [10.1#11] 2d8, 2D8, 2d8l and 2D8L are equivalent', () => {
    expectSameRoll('2d8', '2D8', [3, 4])
    expectSameRoll('2d8l', '2D8L', [3, 4])
    expectSameRoll('4d6r{1}!S{5}', '4D6R{1}!s{5}', [1, 3, 6, 2, 5, 4])
  })

  test('[8.1#2] [12#5] [12#6] only ASCII letters fold: KELVIN SIGN and LONG S are no letters', () => {
    expectRejected('4d6\u212Ah3')
    expectRejected('4d6\u017F{5}')
    expectRejected('4\u0130d6')
  })

  test('[8.1#3] face labels and annotation text keep their case', () => {
    expect(rolled('d{Fire,ICE}', [2]).pool).toEqual(['ICE'])
    expect(rolled('2d6[FiRe]', [1, 2]).result.rolls[0]?.label).toBe('FiRe')
  })
})

describe('8.2 Whitespace', () => {
  test('[8.2#1] [8.2#3] the four whitespace characters are trimmed from the ends', () => {
    expectSameRoll(' 2d6 ', '2d6', [3, 4])
    expectSameRoll('\t\r\n2d6\n', '2d6', [3, 4])
  })

  test.each([
    '4 d6 L',
    '4d6 L',
    '4d6\tL',
    '4d6R{ 1}',
    '4d6 [fire]',
    '2d6 [fire]',
    '1d6 x2',
    '{1d6,1d8} kh'
  ])(
    '[8.2#7] [10.1#11] whitespace only around operators, parentheses, braces and commas: %s is rejected',
    n => expectRejected(n)
  )

  test.each(['\uFEFF2d6', '4d6L\u00A0', '\u20032d6', '2d6\u3000', '\u200B2d6'])(
    '[8.2#4] [12#9] [12#10] no other character is whitespace: %s is rejected',
    n => expectRejected(n)
  )

  test('[8.2#5] a space inside annotation text or a face is kept; around a face it is trimmed', () => {
    expect(rolled('2d6[fire damage]', [1, 2]).result.rolls[0]?.label).toBe('fire damage')
    expect(rolled('d{fire, ice storm }', [2]).pool).toEqual(['ice storm'])
  })

  test.each(['d{a,\tb}', 'd{a\t,b}', 'd{a\n,b}', '2d6[a\rb]', '2d6[\tx]'])(
    '[8.2#6] tab, carriage return and line feed are rejected in text: %s',
    n => expectRejected(n)
  )
})

test('[8.2#7] whitespace may surround operators, parentheses, braces and commas', () => {
  expect(rolled('1d20 + 5', [10]).total).toBe(15)
  expect(rolled('( 1d8 + 4 ) * 2', [5]).total).toBe(18)
  expect(
    rolled('{1d6, 1d8}kh', [
      [3, 6],
      [5, 8]
    ]).total
  ).toBe(5)
  expect(rolled('4d6L +2', [1, 2, 3, 4]).total).toBe(11)
  expect(
    rolled('2d6 + 1d8', [
      [3, 6],
      [4, 6],
      [8, 8]
    ]).total
  ).toBe(15)
})

describe('8.3 Lexical segmentation', () => {
  test('[8.3#1] [8.3#23] parsing is left to right, by committed longest match', () => {
    expect(rolled('2d6!!', [6, 1, 3]).pool).toEqual([9, 1])
    expect(rolled('2d6**2', [3, 4]).total).toBe(14)
  })

  test.each(['4d6Q', '4d6L?', '2d6+', '4d6R{', '4d6~', '1d20+5, 2d6', '4d6LL)', '2d6$'])(
    '[8.3#24] [8.3#5] [9.5#6] [9.5#12] [8.7#32] characters matching nothing are rejected, not discarded: %s',
    n => expectRejected(n)
  )

  test('[8.3#7] [8.3#25] S{ is Count Successes, sa and sd are Sort, sf{ is Subtract Failures', () => {
    expect(rolled('4d6S{5}', [5, 6, 1, 2]).total).toBe(2)
    expect(rolled('4d6sa', [5, 6, 1, 2]).pool).toEqual([1, 2, 5, 6])
    expect(rolled('4d6sf{<3}', [5, 6, 1, 2]).total).toBe(8)
    expectSameRoll('4d6sf<3', '4d6sf{<3}', [5, 6, 1, 2])
  })

  test('[8.3#26] df{ after a die core is Deduct Failures, dF at the die core a Fate die, dc a coin', () => {
    expect(rolled('4d6df{=1}', [6, 6, 1, 3]).total).toBe(14)
    expect(rolled('4dF', [1, -1, 0, 1]).total).toBe(1)
    expect(rolled('4dc', [1, 0, 1, 1]).total).toBe(3)
  })

  test('[8.3#27] ms{< and ms{<= are Margin Below; ms{ and a digit Margin of Success', () => {
    expect(rolled('1d20ms{<15}', [10]).total).toBe(5)
    expect(rolled('1d20ms{<=15}', [10]).total).toBe(5)
    expect(rolled('1d20ms{15}', [10]).total).toBe(-5)
  })

  test('[8.3#30] [8.3#31] after an operand an operator; where an operand is expected a sign or a die core', () => {
    expect(rolled('-1d6+2', [4]).total).toBe(-2)
    expect(rolled('3+1d6', [4]).total).toBe(7)
    expect(rolled('1d6+3', [4]).total).toBe(7)
    expectRejected('1d6+-2')
  })

  test('[8.3#9] [8.3#10] [8.3#11] D{ at the die-core position is Custom Faces; after a die core it is Drop', () => {
    expect(rolled('D{a,b}', [1]).pool).toEqual(['a'])
    expect(rolled('4d6D{1}', [1, 2, 1, 3]).pool).toEqual([2, 3])
    expect(rolled('4d6d{1}', [1, 2, 1, 3]).pool).toEqual([2, 3])
  })

  test('[8.3#28] [8.3#13] [8.3#14] the ! forms are committed: 4d6!!! is Compound then Explode, 4d6!sa Explode then Sort', () => {
    expect(rolled('2d6!!!', [6, 1, 2, 3]).pool).toEqual([8, 1])
    expect(rolled('2d6!!!', [6, 1, 6, 2, 3]).pool).toEqual([14, 1])
    expect(rolled('3d6!sa', [6, 1, 2, 3]).pool).toEqual([1, 2, 3, 6])
  })

  test('[8.3#15] [8.3#16] 4d6!!p and 4d6!!s{...} are rejected; 4d6p! and 4d6S{3}!! are the forms to write', () => {
    expectRejected('4d6!!p')
    expectRejected('4d6!!s{3}')
    expectAccepted('4d6!p!')
    expectAccepted('4d6S{3}!!')
  })

  test('[8.3#17] the longer of two prefixed tokens is taken: KL, KM, KH, dl', () => {
    expectSameRoll('4d6KL', '4d6kl1', [2, 5, 3, 6])
    expectSameRoll('6d6KM', '6d6L1H1', [1, 4, 3, 5, 2, 6])
    expectSameRoll('4d6KH', '4d6K1', [2, 5, 3, 6])
    expectSameRoll('4d6dl', '4d6L', [2, 5, 3, 6])
  })

  test('[8.3#18] [8.3#19] !R{ is Explode then Reroll; !RR{ is Reduction then Reroll', () => {
    expect(rolled('4d6!R{1}', [1, 3, 6, 2, 5, 4]).pool).toEqual([4, 3, 6, 2, 5])
    expect(rolled('1d20!RR{<3}', [20, [12, 12], [2, 10], [9, 20]]).pool).toEqual([20, 12, 9])
  })

  test('[8.3#20] [8.3#29] ** is Multiply Total, * Multiply and // Integer Divide', () => {
    expect(rolled('2d6**2', [3, 4]).total).toBe(14)
    expect(rolled('2d6*2', [3, 4]).total).toBe(14)
    expect(rolled('2d6//2', [3, 4]).total).toBe(3)
  })

  test('[8.3#30] a sign before a die core starts a die expression; before digits alone it is arithmetic', () => {
    expect(
      rolled('1d20+2d6', [
        [10, 20],
        [3, 6],
        [4, 6]
      ]).result.rolls
    ).toHaveLength(2)
    expect(
      rolled('1d20-d4', [
        [10, 20],
        [3, 4]
      ]).total
    ).toBe(7)
    expect(
      rolled('1d20+4dF', [
        [10, 20],
        [3, 3],
        [2, 3],
        [1, 3],
        [2, 3]
      ]).result.rolls
    ).toHaveLength(2)
    expect(
      rolled('1d20+d%', [
        [10, 20],
        [50, 100]
      ]).total
    ).toBe(60)
    expect(rolled('1d20+2', [10]).result.rolls).toHaveLength(1)
  })
})

describe('8.4 Base syntax', () => {
  test('[8.4#1] [8.4#2] [8.4#3] [8.4#4] NdS: N defaults to 1', () => {
    expect(rolled('d6', [4]).pool).toEqual([4])
    expect(rolled('3d6', [4, 5, 6]).pool).toEqual([4, 5, 6])
  })

  test.each(['d%', 'dF', 'dF.1', 'dF.2', 'd{a,b}', 'z6', 'g6', 'DD6', '2dd6'])(
    '[8.4#5] special die types replace dS: %s',
    n => expectAccepted(n)
  )

  test.each(['04d6', 'd06', 'g06', '2DD06', 'z06', '4d6R{1}02', '4d6K02', '4d6!s{04}'])(
    '[8.4#6] quantities, sides, sizes and Reroll and Keep counts have no leading zero: %s is rejected',
    n => expectRejected(n)
  )

  test('[8.4#7] other operands may have leading zeros: 4d6L02 is 4d6L2', () => {
    expectSameRoll('4d6L02', '4d6L2', [3, 5, 2, 6])
    expectSameRoll('2d6+03', '2d6+3', [3, 5])
    expectSameRoll('4d6D{>04}', '4d6D{>4}', [3, 5, 2, 6])
  })
})

describe('8.5 to 8.8', () => {
  test('[8.5#1] modifiers follow the die core', () => {
    expectRejected('L4d6')
    expectAccepted('4d6L')
  })

  test('[8.6#1] [8.6#3] [8.6#4] [8.6#5] [8.6#6] annotations sit in brackets before any repeat', () => {
    expectAccepted('2d6+3[fire damage]')
    expectAccepted('2d6[fire damage]+3')
    expectAccepted('1d8[healing]')
    expectAccepted('4d6L[strength]x6')
  })

  test('[8.6#2] an annotation with a control character or line break is rejected', () => {
    expectRejected('2d6[a\nb]')
    expectRejected('2d6[a\u0001b]')
  })

  test('[8.7#11] [8.7#29] [8.7#18] [2#33] a sign joins each die expression: 1d20+5+2d6 adds 5 and 2d6', () => {
    expect(
      rolled('1d20+5+2d6', [
        [10, 20],
        [3, 6],
        [4, 6]
      ]).total
    ).toBe(22)
    expect(
      rolled('1d20-2d6', [
        [10, 20],
        [3, 6],
        [4, 6]
      ]).total
    ).toBe(3)
  })

  test('[8.7#21] the first die expression may carry a sign', () => {
    expect(rolled('-1d6', [4]).total).toBe(-4)
    expect(rolled('+1d6', [4]).total).toBe(4)
  })

  test('[8.7#29] [2#19] each die expression has its own pool, and a modifier binds to the one before it', () => {
    const { pools, total } = rolled('1d20+5+2d6L', [
      [10, 20],
      [3, 6],
      [4, 6]
    ])
    expect(pools).toEqual([[10], [4]])
    expect(total).toBe(19)
  })

  test('[8.7#30] any die type may start a die expression', () => {
    expectAccepted('1d20+4dF')
    expectAccepted('2d6-g6')
    expectAccepted('1d20+z6')
    expectAccepted('1d20+3DD6')
    expectAccepted('1d20+d{1,2}')
  })

  test('[8.7#19] [8.7#21] 1d20-1d6+3 on [10] and [1] is 12, and -1d6+2 on [4] is -2', () => {
    expect(
      rolled('1d20-1d6+3', [
        [10, 20],
        [1, 6]
      ]).total
    ).toBe(12)
    expect(rolled('-1d6+2', [4]).total).toBe(-2)
    expect(rolled('1d8+4*2', [5]).total).toBe(13)
    expect(rolled('2d6+1*2+3', [3, 4]).total).toBe(12)
    expect(rolled('2d6*2*3', [3, 4]).total).toBe(42)
  })

  test.each(['d{a,b}+1d6', '1d6+d{a,b}', 'd{a,b}x2', '2d{a,b}-1d4', '2d{a,b}+1', '(2d{a,b})'])(
    '[8.7#31] string faces with anything but their modifiers and annotation are rejected: %s',
    n => expectRejected(n)
  )

  test('[8.7#10] several independent rolls go through the API as several arguments', () => {
    const result = roll('1d20+5' as DiceNotation, '2d6' as DiceNotation, { randomFn: () => 0 })
    expect(result.rolls).toHaveLength(2)
  })

  test('[8.8#1] [8.8#2] [8.8#3] xN is a repeat when only further repeats follow it', () => {
    expect(rolled('4d6Lx2', [6, 1, 3, 2, 4, 4, 2, 5]).result.rolls).toHaveLength(2)
    expect(
      rolled(
        '4d6x2x3',
        Array.from({ length: 24 }, () => 3)
      ).result.rolls
    ).toHaveLength(6)
  })

  test('[8.8#6] an xN with more notation after it is Foundry explode: 5d10x10cs>=8 explodes on 10', () => {
    expect(rolled('5d10x10cs>=8', [10, 3, 8, 1, 9, 4]).pool).toEqual([10, 3, 8, 1, 9, 4])
    expect(rolled('5d10x10cs>=8', [10, 3, 8, 1, 9, 4]).total).toBe(3)
  })

  test('[8.8#5] an xN followed by an annotation alone is rejected', () => {
    expectRejected('4d6Lx6[stats]')
  })
})
