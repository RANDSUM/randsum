/**
 * Appendix F: each ABNF rule and prose constraint, checked by notations the
 * rule derives (accepted) and notations it does not (rejected).
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expectAccepted, expectRejected, expectSameRoll, rolled } from '../support'

const SPEC = readFileSync(
  join(import.meta.dir, '../../../../notation-spec/spec/v0.10.0.md'),
  'utf8'
)
const ABNF = SPEC.slice(SPEC.indexOf('```abnf'), SPEC.indexOf('```', SPEC.indexOf('```abnf') + 3))

/** [claims, notations the rule derives, notations it does not]. */
const RULES: readonly (readonly [string, readonly string[], readonly string[]])[] = [
  ['[F#36] rdn-input = expression *repeat', ['2d6', '2d6x3', '2d6x2x3'], ['x3', '2d6x0']],
  [
    '[F#37] expression = [sign] die-expression *( sign die-expression )',
    ['-1d6', '+1d6+2d8', '1d20-1d4'],
    ['1d6 1d8', '1d6++1d8']
  ],
  [
    '[F#38] die-expression: modifiers and annotations, then arithmetic and annotations',
    ['4d6L[a]+2', '4d6[a]L+2', '4d6L+2[a]'],
    ['4d6+2L', '4d6+2[a]L']
  ],
  ['[F#39] sign = "+" / "-"', ['1d6+1d4', '1d6-1d4'], ['1d6*1d4', '1d6/1d4']],
  [
    '[F#41] die-core is one of the seven die types',
    ['3DD6', '2g6', '4dF', 'z6', 'd{a}', 'd%', '3d6'],
    ['3x6', '3q6']
  ],
  [
    '[F#42] standard-die = [quantity] %i"d" positive-integer',
    ['d6', '3d6', '3D6'],
    ['3d', '3d0', 'dd']
  ],
  [
    '[F#43] custom-faces-die = [quantity] %i"d" "{" face-list "}"',
    ['d{a}', '2D{a,b}'],
    ['d{', 'd{a']
  ],
  ['[F#44] face-list = face-value *( "," face-value )', ['d{a,b,c}'], ['d{a,,b}', 'd{,}']],
  [
    '[F#45] [F#46] [F#47] [F#20] [P7] face-value: text with inner spaces, trimmed spaces around it',
    ['d{ a b }', 'd{a b}'],
    ['d{ }', 'd{a,  }']
  ],
  ['[F#48] face-text: a text character but space, "," and "}"', ['d{#!~}', 'd{é}'], ['d{a}b}']],
  ['[F#49] geometric-die = [quantity] %i"g" positive-integer', ['g6', '3G6'], ['g', 'g0']],
  [
    '[F#50] draw-die = [quantity] %i"dd" positive-integer',
    ['DD6', '3dd6', '3Dd6'],
    ['3DD', '3DD0']
  ],
  ['[F#51] percentile-die = [quantity] %i"d" "%"', ['d%', '3D%'], ['d%%', 'd%1']],
  [
    '[F#52] fate-die = [quantity] %i"dF" ["." ("1" / "2")]',
    ['dF', '4df', 'dF.1', 'dF.2'],
    ['dF.3', 'dF.', 'dF.0']
  ],
  ['[F#53] zero-bias-die = [quantity] %i"z" positive-integer', ['z6', '3Z6'], ['z', 'z0']],
  ['[F#54] quantity = positive-integer', ['1d6', '10d6'], ['0d6', '01d6']],
  ['[F#56] condition-block = "{" condition-list "}"', ['4d6R{1}'], ['4d6R1}', '4d6R{1']],
  [
    '[F#57] condition-list = condition *( "," condition )',
    ['4d6D{1,2,>5}'],
    ['4d6D{1,}', '4d6D{}']
  ],
  [
    '[F#58] condition = [comparison-op] non-neg-integer',
    ['4d6D{0}', '4d6D{>=3}'],
    ['4d6D{>=}', '4d6D{a}']
  ],
  [
    '[F#59] comparison-op = ">=" / "<=" / ">" / "<" / "="',
    ['4d6D{>=3}', '4d6D{<=3}', '4d6D{>3}', '4d6D{<3}', '4d6D{=3}'],
    ['4d6D{!=3}', '4d6D{=<3}', '4d6D{==3}']
  ],
  [
    '[F#61] modifier: every alternative is a modifier',
    [
      '4d6C{>5}V{1=2}R{1}!UL',
      '4d6ro{1}!!sa',
      '4d6!pWD{1}H',
      '4d6KMS{5}',
      '4d6klF{2}',
      '4d6K#{3}',
      '4d6ms{2}',
      '4d6!s{8}',
      '4d6!i',
      '4d6!r',
      '4d6dh'
    ],
    []
  ],
  [
    '[F#62] arithmetic: Multiply Total, Multiply, Integer Divide, Modulo, Minus, Plus',
    ['2d6**2', '2d6*2', '2d6//2', '2d6%2', '2d6-2', '2d6+2'],
    ['2d6^2']
  ],
  ['[F#64] mod-cap = %i"C" condition-block', ['4d6C{>5}', '4d6c{<2}'], ['4d6C>5', '4d6C{}']],
  [
    '[F#65] [F#66] mod-replace and replace-list',
    ['4d6V{1=2}', '4d6v{1=2,3=4}'],
    ['4d6V{}', '4d6V{1=2,}']
  ],
  [
    '[F#67] replace-pair = [replace-op] non-neg-integer "=" non-neg-integer',
    ['4d6V{>3=6}', '4d6V{1=0}'],
    ['4d6V{1=}', '4d6V{=3}']
  ],
  [
    '[F#68] replace-op = ">=" / "<=" / ">" / "<"',
    ['4d6V{>=3=6}', '4d6V{<=3=6}', '4d6V{>3=6}', '4d6V{<3=6}'],
    ['4d6V{=3=6}']
  ],
  [
    '[F#70] mod-reroll = %i"R" condition-block [positive-integer]',
    ['4d6R{1}', '4d6r{1}2'],
    ['4d6R{1}0', '4d6R{}']
  ],
  [
    '[F#71] mod-reroll-once = %i"ro" condition-block',
    ['4d6ro{1}', '4d6RO{1}'],
    ['4d6ro', '4d6ro{1}1']
  ],
  ['[F#72] mod-explode = "!" [condition-block]', ['4d6!', '4d6!{>4}'], ['4d6!{}']],
  [
    '[F#73] mod-compound = "!!" [non-neg-integer / condition-block]',
    ['4d6!!', '4d6!!3', '4d6!!0', '4d6!!{>4}'],
    ['4d6!!3{>4}']
  ],
  [
    '[F#74] mod-penetrate = "!" %i"p" [non-neg-integer / condition-block]',
    ['4d6!p', '4d6!P2', '4d6!p{>4}'],
    ['4d6!p2{>4}']
  ],
  [
    '[F#75] mod-explode-seq = "!" %i"s" "{" sides-list "}"',
    ['4d6!s{4,8}', '4d6!S{4}'],
    ['4d6!s{}', '4d6!s4']
  ],
  ['[F#76] mod-inflation = "!" %i"i"', ['4d6!i', '4d6!I'], ['4d6!i{4}']],
  ['[F#77] mod-reduction = "!" %i"r"', ['4d6!r', '4d6!R'], []],
  ['[F#78] mod-wild-die = %i"W"', ['4d6W', '4d6w'], ['4d6W2']],
  [
    '[F#79] mod-unique = %i"U" ["{" non-neg-integer *("," non-neg-integer) "}"]',
    ['4d6U', '4d6u{1,2}'],
    ['4d6U{}', '4d6U{>1}']
  ],
  ['[F#80] mod-drop-lowest = %i"L" [non-neg-integer]', ['4d6L', '4d6l2', '4d6L0'], []],
  ['[F#81] mod-drop-highest = %i"H" [non-neg-integer]', ['4d6H', '4d6h2', '4d6H0'], []],
  ['[F#82] mod-drop-conditional = %i"D" condition-block', ['4d6D{1}', '4d6d{>5}'], ['4d6D{}']],
  [
    '[F#83] mod-keep = %i"K" [%i"H"] [positive-integer]',
    ['4d6K', '4d6k2', '4d6KH', '4d6kh2'],
    ['4d6K0']
  ],
  ['[F#84] mod-keep-lowest = %i"kl" [positive-integer]', ['4d6kl', '4d6KL2'], ['4d6kl0']],
  ['[F#85] mod-keep-middle = %i"km" [positive-integer]', ['6d6km', '6d6KM2'], ['6d6KM0']],
  ['[F#87] mod-count = "#" condition-block', ['4d6#{>3}'], ['4d6#>3', '4d6#{}']],
  [
    '[F#88] mod-count-successes = %i"S" "{" non-neg-integer ["," non-neg-integer] "}"',
    ['4d6S{5}', '4d6s{5,1}'],
    ['4d6S{>5}', '4d6S{5,1,2}']
  ],
  [
    '[F#89] mod-count-failures = %i"F" "{" non-neg-integer "}"',
    ['4d6F{2}', '4d6f{2}'],
    ['4d6F{2,3}', '4d6F{<2}']
  ],
  ['[F#90] mod-multiply = "*" non-neg-integer', ['2d6*0', '2d6*3'], ['2d6*', '2d6*-1']],
  ['[F#91] mod-plus = "+" non-neg-integer', ['2d6+0', '2d6+3'], ['2d6+']],
  ['[F#92] mod-minus = "-" non-neg-integer', ['2d6-0', '2d6-3'], ['2d6-']],
  ['[F#93] mod-integer-divide = "//" positive-integer', ['2d6//3'], ['2d6//0', '2d6//']],
  ['[F#94] mod-modulo = "%" positive-integer', ['2d6%3'], ['2d6%0', '2d6%']],
  ['[F#95] mod-multiply-total = "**" non-neg-integer', ['2d6**0', '2d6**3'], ['2d6**']],
  [
    '[F#96] mod-margin-of-success = %i"ms" "{" non-neg-integer "}"',
    ['1d20ms{5}', '1d20MS{0}'],
    ['1d20ms{}', '1d20ms{>5}']
  ],
  [
    '[F#98] mod-foundry: drop, reroll, x, clamp, count and ms spellings',
    ['4d10dh', '4d10r', '4d10x+1', '4d10min2', '4d10cs', '4d10ms5'],
    []
  ],
  [
    '[F#99] bare-condition = [comparison-op] non-neg-integer',
    ['4d10r<3', '4d10r3', '4d10cs>=8'],
    ['4d10r<']
  ],
  [
    '[F#100] foundry-drop = ( %i"dh" / %i"dl" / %i"d" ) [non-neg-integer]',
    ['4d10dh', '4d10DL2', '4d10d', '4d10d2'],
    []
  ],
  [
    '[F#101] foundry-reroll = ( %i"rr" / %i"r" ) [bare-condition]',
    ['4d10rr', '4d10RR<3', '4d10r', '4d10r=2'],
    []
  ],
  ['[F#102] foundry-x = %i"x" [bare-condition]', ['4d10x+1', '4d10X>8+1', '4d10x=10+1'], []],
  [
    '[F#103] foundry-clamp = ( %i"min" / %i"max" ) non-neg-integer',
    ['4d10min2', '4d10MAX8'],
    ['4d10min', '4d10max']
  ],
  [
    '[F#104] foundry-count = ( %i"cs" / %i"cf" / %i"df" ) [bare-condition] / %i"even" / %i"odd"',
    ['4d10cs', '4d10CF<3', '4d10cs>8df<2', '4d10even', '4d10ODD'],
    []
  ],
  ['[F#105] foundry-ms = %i"ms" bare-condition', ['1d20ms5', '1d20ms>=5'], ['1d20ms']],
  [
    '[F#106] [F#107] [F#108] foundry-x-once, foundry-x-limit and foundry-sf derive, and are rejected',
    [],
    ['4d10xo', '4d10x5=10', '4d10sf']
  ],
  ['[F#110] repeat = %i"x" positive-integer', ['2d6x2', '2d6X3'], ['2d6x0', '2d6x02']],
  ['[F#111] mod-sort = %i"sa" / %i"sd"', ['4d6sa', '4d6SD'], ['4d6sx']],
  [
    '[F#112] [F#113] annotation: one or more characters but "]"',
    ['2d6[a]', '2d6[ ]', '2d6[a b]'],
    ['2d6[]', '2d6[a]]']
  ],
  [
    '[F#114] text-non-ascii: the Unicode Assignables above ASCII, less U+2028 and U+2029',
    [
      '2d6[\u00A0]',
      '2d6[\u2027]',
      '2d6[\u202A]',
      '2d6[\uE000]',
      '2d6[\uFDCF]',
      '2d6[\uFDF0]',
      '2d6[\uFFFD]',
      '2d6[\u{10000}]',
      '2d6[\u{10FFFD}]'
    ],
    [
      '2d6[\u2028]',
      '2d6[\u2029]',
      '2d6[\uFDD0]',
      '2d6[\uFFFE]',
      '2d6[\u{1FFFF}]',
      '2d6[\u{10FFFE}]',
      '2d6[\u0080]'
    ]
  ],
  ['[F#116] positive-integer = %x31-39 *DIGIT', ['1d6', '19d6'], ['0d6', '09d6']],
  ['[F#117] non-neg-integer = 1*DIGIT', ['2d6+0', '2d6+007'], ['2d6+a']],
  [
    '[F#118] sides-list = positive-integer *( "," positive-integer )',
    ['4d6!s{4,6,8}'],
    ['4d6!s{4,0}', '4d6!s{4,}']
  ],
  ['[F#119] [F#2] DIGIT is %x30-39', ['2d6+0123456789'], ['2d6+\u0661', '2d6+\uFF11']]
]

describe('Appendix F: ABNF rules', () => {
  test.each(RULES)('%s', (_, accepted, rejected) => {
    accepted.forEach(expectAccepted)
    rejected.forEach(expectRejected)
  })

  test('[F#34] [F#35] [F#40] [F#55] [F#60] [F#63] [F#69] [F#86] [F#97] [F#109] [F#115] the grammar is grouped under its section comments, in order', () => {
    const headings = [
      ';; Top Level',
      ';; Core Die Types',
      ';; Condition Expressions',
      ';; Modifiers',
      ';; Stage 1',
      ';; Stage 2',
      ';; Stage 3',
      ';; Foundry VTT spellings',
      ';; Non-Modifier Features',
      ';; Numeric Primitives'
    ]
    const positions = headings.map(h => ABNF.indexOf(h))
    positions.forEach(p => expect(p).toBeGreaterThan(-1))
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    expect(ABNF).toContain('RANDSUM Dice Notation (RDN) 0.10.0')
    expect(ABNF.search(/mod-cap\s+=/)).toBeGreaterThan(ABNF.indexOf(';; Stage 1'))
    expect(ABNF.search(/mod-count\s+=/)).toBeGreaterThan(ABNF.indexOf(';; Stage 3'))
  })

  test('[F#1] [F#3] [F#4] alphabetic literals use %i, so letters match in either case; terminals are code points', () => {
    expect(ABNF.replace(/;.*$/gm, '')).not.toMatch(/(?<![%i])"[A-Za-z]+"/)
    expectSameRoll('4D6KH2', '4d6kh2', [2, 5, 3, 6])
    expectAccepted('2d6[🐉]')
  })

  test('[F#5] the grammar describes input with its ends trimmed', () => {
    expectAccepted(' 2d6 ')
  })

  test('[F#6] [F#7] [F#29] P10: of overlapping tokens, the longest is taken', () => {
    expectSameRoll('4d6kh', '4d6K', [2, 5, 3, 6])
    expectSameRoll('4d10dl', '4d10L', [7, 1, 9, 2])
    expectSameRoll('4d10rr', '4d10R{1}', [1, 2, 3, 4, 5])
    expectSameRoll('2d6**2', '2d6*2', [3, 4])
  })

  test('[F#8] P1: S{ is Count Successes, Sa and Sd are Sort', () => {
    expect(rolled('4d6S{5}', [5, 6, 1, 2]).total).toBe(2)
    expect(rolled('4d6Sa', [5, 6, 1, 2]).pool).toEqual([1, 2, 5, 6])
  })

  test('[F#9] P2: ** before digits is Multiply Total', () => {
    expectRejected('2d6*2*2')
    expectAccepted('2d6*2**2')
  })

  test('[F#10] [F#11] [F#12] [F#13] P3: ! forms are tried longest first and committed', () => {
    expect(rolled('2d6!!!', [6, 1, 2, 3]).pool).toEqual([8, 1])
    expectRejected('4d6!!p')
    expectRejected('4d6!!s{4}')
    expect(rolled('4d6!R{<3}', [1, 3, 6, 2, 5, 4, 3]).pool).toEqual([4, 3, 6, 3, 5])
    expectAccepted('1d20!RR{<3}')
  })

  test('[F#14] [F#15] P4: a sign before a die core starts a die expression; before digits it is arithmetic', () => {
    expect(
      rolled('1d6+3d6', [
        [1, 6],
        [2, 6],
        [3, 6],
        [4, 6]
      ]).result.rolls
    ).toHaveLength(2)
    expect(rolled('1d6+3', [1]).result.rolls).toHaveLength(1)
  })

  test('[F#16] P5: more than one Count-family modifier is rejected', () => {
    expectRejected('4d6#{1}S{5}')
  })

  test('[F#17] [F#18] P6: a modifier appears once, unless it adds up or is the same flag', () => {
    expectRejected('4d6!s{4}!i')
    expectRejected('4d6!i!r')
    expectRejected('4d6!{>4}!')
    expectAccepted('4d6LL')
    expectAccepted('4d6!!')
    expectAccepted('2d6+1+1')
  })

  test('[F#19] one annotation, and not both Keep and Keep lowest', () => {
    expectRejected('2d6[a][b]')
    expectRejected('4d6K2kl')
  })

  test('[F#21] whitespace elsewhere is not derivable, and text holds no control characters', () => {
    expectRejected('2d6 +1')
    expectRejected('2d6[\u0001]')
  })

  test('[F#22] [F#23] [F#24] P8: strings the grammar derives but the prose rejects', () => {
    ;[
      'g6L',
      '4dF!',
      '1d6R{7}',
      '7d6U',
      '2d6L2',
      '2d20K1H',
      '5d10#{>=3,<8}',
      '4d6!L!',
      '4d6ms{5}#{>3}',
      '4d6HD{1}',
      '5d6LW',
      'd{a,b}+1d6',
      '1d6+99999999999999999999',
      '10000d6x1001'
    ].forEach(expectRejected)
  })

  test('[F#25] [F#26] P9: Foundry spellings only where no RDN modifier matches; x digits is a repeat at the end', () => {
    expect(rolled('4d6R{1}', [1, 2, 3, 4, 5]).pool).toEqual([5, 2, 3, 4])
    expect(rolled('2d6x2', [1, 2, 3, 4]).result.rolls).toHaveLength(2)
    expect(rolled('2d6x2+1', [2, 3, 4]).pool).toEqual([2, 3, 4])
    expectRejected('2d6x2[a]')
    expectAccepted('2d6[a]x2')
  })

  test('[F#27] each spelling becomes its RDN modifier, and min with max is one Cap, cs with df one Count', () => {
    expectAccepted('4d10min2max8')
    expectAccepted('4d10cs>8df<2')
    expectRejected('4d10min2C{>8}')
    expectRejected('4d10cs>8F{2}')
  })

  test('[F#28] the Foundry forms the prose rejects', () => {
    ;[
      '4d10xo',
      '4d10x5=10',
      '4d10sf',
      '1d20ms<5',
      '1d6x=7+1',
      '4dFcs',
      '2d101even',
      '4d10df1'
    ].forEach(expectRejected)
  })

  test('[F#30] [F#31] [F#32] [F#33] P10 examples', () => {
    expectSameRoll('4d6dl', '4d6L', [2, 5, 3, 6])
    expectSameRoll('4d6kh', '4d6K', [2, 5, 3, 6])
    expect(rolled('4d6kms{3}', [1, 4, 3, 6]).total).toBe(2)
    expectRejected('4d6kms3')
    expectRejected('4d6dF{3}')
  })
})
