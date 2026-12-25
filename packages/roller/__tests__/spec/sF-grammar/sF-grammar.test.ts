/**
 * Appendix F: each ABNF rule and prose constraint, checked by notations the
 * rule derives (accepted) and notations it does not (rejected).
 */
import { describe, expect, test } from 'bun:test'
import { specText } from '../claims/registry'
import { expectAccepted, expectRejected, expectSameRoll, rolled } from '../support'

const SPEC = specText('v0.15.0')
const ABNF = SPEC.slice(SPEC.indexOf('```abnf'), SPEC.indexOf('```', SPEC.indexOf('```abnf') + 3))

/** [claims, notations the rule derives, notations it does not]. */
const RULES: readonly (readonly [string, readonly string[], readonly string[]])[] = [
  ['[F#36] rdn-input = expression *repeat', ['2d6', '2d6x3', '2d6x2x3'], ['x3', '2d6x0']],
  [
    '[F#143] expression = sum *( ows mod-multiply-total *( ows ( add-op ows term / mul-op ows factor ) ) )',
    ['2d6+3**2', '2d6**2+1', '2d6**2*3', '2d6+1**2**3'],
    ['2d6**', '2d6**2**']
  ],
  [
    '[F#144] sum = [sign ows] term *( ows add-op ows term )',
    ['-1d6', '+1d6+2d8', '1d20-1d4', '- 1d6 + 2'],
    ['1d6 1d8', '1d6++1d8']
  ],
  ['[F#145] term = factor *( ows mul-op ows factor )', ['2*1d6', '1d6*1d4//2%3'], ['1d6**1d4']],
  [
    '[F#146] factor = die-expression / number-operand / group-paren / pool-group',
    ['1d6', '2+1d6', '(1d6)', '{1d6,1d8}'],
    ['1d6+[a]']
  ],
  [
    '[F#147] group-paren = "(" ows expression ows ")"',
    ['(1d6+2)*2', '( 1d6 )'],
    ['()', '(1d6', '1d6)']
  ],
  ['[F#148] number-operand = non-neg-integer [annotation]', ['1d6+2[str]', '2+1d6'], ['1d6+[a]2']],
  ['[F#39] sign = "+" / "-"', ['+1d6', '-1d6+2'], ['*1d6', '++1d6']],
  ['[F#149] add-op = "+" / "-"', ['1d6+1d4', '1d6-1d4'], ['1d6/1d4']],
  ['[F#150] mul-op = "*" / "//" / "%"', ['1d6*1d4', '1d6//2', '1d6%2'], ['1d6/2', '1d6^2']],
  [
    '[F#151] ows = *( %x20 / %x09 / %x0A / %x0D )',
    ['2d6 + 1', '2d6\t+1', '2d6\n+\r1'],
    ['2d6\u00A0+1', '2d6\uFEFF+1']
  ],
  [
    '[F#152] die-expression = die-core *( modifier / annotation )',
    ['4d6L[a]+2', '4d6[a]L+2', '4d6L+2[a]'],
    ['4d6+2L', '4d6+2[a]L']
  ],
  [
    '[F#153] [F#154] pool-group = "{" ows expression *( ows "," ows expression ) ows "}" *group-filter [group-count]',
    ['{1d6,1d8}', '{ 4d6L , 3d8+1 }K', '{1d6,1d8}kh#{>3}'],
    ['{}', '{1d6,}', '{1d6,1d8} K']
  ],
  [
    '[F#155] group-filter = mod-keep / mod-keep-lowest / mod-drop-lowest / mod-drop-highest / alt-drop',
    ['{1d6,1d8,1d10}K', '{1d6,1d8}kl', '{1d6,1d8}L', '{1d6,1d8}H', '{1d6,1d8}dl'],
    ['{1d6,1d8}!', '{1d6,1d8}R{1}']
  ],
  [
    '[F#199] group-count = mod-count / alt-count-group / alt-target',
    ['{1d6,1d8}#{>3}', '{1d6,1d8}>=3'],
    ['{1d6,1d8}#{>3}#{<2}']
  ],
  [
    '[F#157] alt-count-group = ( %i"cs" / %i"cf" ) bare-condition',
    ['{1d6,1d8}cs>3', '{1d6,1d8}CF<2'],
    ['{1d6,1d8}cs']
  ],
  [
    '[F#158] die-core is one of the eight die types',
    ['3DD6', '2g6', '4dF', '4dc', 'z6', 'd{a}', 'd%', '3d6'],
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
    '[F#45] [F#46] [F#47] [F#130] [P7] face-value: text with inner spaces, trimmed spaces around it',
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
  ['[F#159] coin-die = [quantity] %i"dc"', ['dc', '4DC'], ['0dc', 'dcc2c']],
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
    '[F#160] modifier: every alternative is a modifier',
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
      '4d6dh',
      '4d6!o',
      '4d6!2',
      '4d6sf{1}',
      '4d6df{1}',
      '4d6ms{<9}',
      '4dcc'
    ],
    []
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
    ['4d6ro{}', '4d6ro{1}1']
  ],
  ['[F#72] mod-explode = "!" [condition-block]', ['4d6!', '4d6!{>4}'], ['4d6!{}']],
  [
    '[F#161] mod-explode-once = "!" %i"o" [condition-block]',
    ['4d6!o', '4d6!O{>4}'],
    ['4d6!o{}', '4d6!o2']
  ],
  [
    '[F#162] mod-explode-limit = "!" positive-integer [condition-block]',
    ['4d6!2', '4d6!3{>4}'],
    ['4d6!0', '4d6!02']
  ],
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
  [
    '[F#163] mod-subtract-failures = %i"sf" condition-block',
    ['4d6sf{<3}', '4d6SF{1,2}'],
    ['4d6sf{}']
  ],
  ['[F#164] mod-deduct-failures = %i"df" condition-block', ['4d6df{=1}', '4d6DF{<2}'], ['4d6df{}']],
  [
    '[F#165] [F#136] mod-coin-call = %i"c" [non-neg-integer], only on a coin-die',
    ['4dcc', '4dcC0', '4dcc1'],
    ['4d6c1', '4dcc1c1', '4dcc1#{1}']
  ],
  ['[F#95] mod-multiply-total = "**" non-neg-integer', ['2d6**0', '2d6**3'], ['2d6**']],
  [
    '[F#96] mod-margin-of-success = %i"ms" "{" non-neg-integer "}"',
    ['1d20ms{5}', '1d20MS{0}'],
    ['1d20ms{}', '1d20ms{>5}']
  ],
  [
    '[F#166] mod-margin-below = %i"ms" "{" ( "<=" / "<" ) non-neg-integer "}"',
    ['1d20ms{<15}', '1d20MS{<=15}'],
    ['1d20ms{<}', '1d20ms{<15,3}']
  ],
  [
    '[F#186] mod-alt: drop, reroll, x, clamp, count, ms, xo, x-limit, sf, ro, e, ra, compare, p, s and target spellings',
    [
      '4d10dh',
      '4d10r',
      '4d10x+1',
      '4d10min2',
      '4d10cs',
      '4d10ms5',
      '4d10xo',
      '4d10x5=10',
      '4d10sf',
      '4d10ro',
      '4d10e10',
      '4d10ra10',
      '4d10!>8',
      '4d10!!>8',
      '4d10!p>8',
      '4d10p<3',
      '4d10s',
      '4d10>=8'
    ],
    []
  ],
  [
    '[F#99] bare-condition = [comparison-op] non-neg-integer',
    ['4d10r<3', '4d10r3', '4d10cs>=8'],
    ['4d10r<']
  ],
  [
    '[F#187] alt-drop = ( %i"dh" / %i"dl" / %i"ph" / %i"pl" / %i"d" ) [non-neg-integer]',
    ['4d10dh', '4d10DL2', '4d10d', '4d10d2', '4d10ph', '4d10PL2'],
    []
  ],
  [
    '[F#170] alt-reroll = ( %i"rr" / %i"r" ) [bare-condition]',
    ['4d10rr', '4d10RR<3', '4d10r', '4d10r=2'],
    []
  ],
  ['[F#171] alt-x = %i"x" [bare-condition]', ['4d10x+1', '4d10X>8+1', '4d10x=10+1'], []],
  [
    '[F#197] alt-clamp = ( %i"min" / %i"max" / %i"mi" / %i"ma" ) non-neg-integer',
    ['4d10min2', '4d10MAX8', '4d10mi2', '4d10MA8'],
    ['4d10min', '4d10max']
  ],
  [
    '[F#173] alt-count = ( %i"cs" / %i"cf" / %i"df" ) [bare-condition] / %i"even" / %i"odd"',
    ['4d10cs', '4d10CF<3', '4d10cs>8df<2', '4d10even', '4d10ODD'],
    []
  ],
  ['[F#174] alt-ms = %i"ms" bare-condition', ['1d20ms5', '1d20ms>=5'], ['1d20ms']],
  ['[F#175] alt-x-once = %i"xo" [bare-condition]', ['4d10xo', '4d10XO>8'], ['4d10xo>']],
  [
    '[F#176] alt-x-limit = %i"x" positive-integer comparison-op non-neg-integer',
    ['4d10x5=10', '4d10x2>8'],
    ['4d10x0=10', '4d10x5=']
  ],
  ['[F#177] alt-sf = %i"sf" [bare-condition]', ['4d10sf', '4d10sf<3', '4d10SF2'], ['4d10sf<']],
  ['[F#110] repeat = %i"x" positive-integer', ['2d6x2', '2d6X3'], ['2d6x0', '2d6x02']],
  ['[F#111] mod-sort = %i"sa" / %i"sd"', ['4d6sa', '4d6SD'], ['4d6sb']],
  ['[F#188] alt-drop-match = %i"p" bare-condition', ['4d6p<3', '4d6P6'], ['4d6p', '4d6p<']],
  ['[F#189] alt-reroll-once = %i"ro" [bare-condition]', ['4d6ro', '4d6RO<3', '4d6ro2'], ['4d6ro<']],
  ['[F#190] alt-e = %i"e" bare-condition', ['4d6e6', '4d6E>4'], ['4d6e', '4d6e>']],
  ['[F#191] alt-ra = %i"ra" bare-condition', ['4d6ra6', '4d6RA>=5'], ['4d6ra', '4d6ra<']],
  [
    '[F#192] alt-explode-compare = "!" comparison-op non-neg-integer',
    ['4d6!>4', '4d6!=6', '4d6!<=1'],
    ['4d6!<>3', '4d6!>']
  ],
  [
    '[F#193] alt-compound-compare = "!!" comparison-op non-neg-integer',
    ['4d6!!>4', '4d6!!=6'],
    ['4d6!!>']
  ],
  [
    '[F#194] alt-penetrate-compare = "!" %i"p" comparison-op non-neg-integer',
    ['4d6!p>4', '4d6!P>=5'],
    ['4d6!p>']
  ],
  ['[F#195] alt-sort = %i"s"', ['4d6s', '4d6S+1'], []],
  [
    '[F#196] alt-target = ( ">=" / "<=" / ">" / "<" / "=" ) non-neg-integer',
    ['4d6>=4', '4d6<3', '4d6=6', '4d6>4', '4d6<=2'],
    ['4d6>=', '4d6=>4']
  ],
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

  test('[F#180] [F#35] [F#40] [F#55] [F#60] [F#63] [F#69] [F#86] [F#153] [F#167] [F#109] [F#115] the grammar is grouped under its section comments, in order', () => {
    const headings = [
      ';; Top Level',
      ';; Pool Groups',
      ';; Core Die Types',
      ';; Condition Expressions',
      ';; Modifiers',
      ';; Stage 1',
      ';; Stage 2',
      ';; Stage 3',
      ';; Alternative spellings',
      ';; Non-Modifier Features',
      ';; Numeric Primitives'
    ]
    const positions = headings.map(h => ABNF.indexOf(h))
    positions.forEach(p => expect(p).toBeGreaterThan(-1))
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    expect(ABNF).toContain('RANDSUM Dice Notation (RDN) 0.15.0')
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

  test('[F#120] [F#7] [F#184] P10: of overlapping tokens, the longest is taken', () => {
    expectSameRoll('4d6kh', '4d6K', [2, 5, 3, 6])
    expectSameRoll('4d10dl', '4d10L', [7, 1, 9, 2])
    expectSameRoll('4d10rr', '4d10R{1}', [1, 2, 3, 4, 5])
    expectSameRoll('2d6**2', '2d6*2', [3, 4])
    expectSameRoll('4d6ra6', '4d6!1{6}', [6, 2, 6, 3, 5])
    expectSameRoll('4d6pl', '4d6L', [2, 5, 3, 6])
    expectSameRoll('4d10max8mi3', '4d10C{<3,>8}', [7, 1, 9, 2])
  })

  test('[F#185] 4d6!>4 is Explode on more than 4, never ! then a Count', () => {
    expectSameRoll('4d6!>4', '4d6!{>4}', [5, 2, 6, 3, 1, 2])
  })

  test('[F#181] P1: S{ is Count Successes, Sa and Sd are Sort, sf is Subtract Failures, s alone sorts', () => {
    expect(rolled('4d6S{5}', [5, 6, 1, 2]).total).toBe(2)
    expect(rolled('4d6Sa', [5, 6, 1, 2]).pool).toEqual([1, 2, 5, 6])
    expect(rolled('4d6s', [5, 6, 1, 2]).pool).toEqual([1, 2, 5, 6])
    expectSameRoll('4d6sf<2', '4d6sf{<2}', [5, 6, 1, 2])
  })

  test('[F#122] P2: ** before digits is Multiply Total', () => {
    expect(rolled('2d6+1**2', [3, 4]).total).toBe(16)
    expectRejected('2d6***2')
  })

  test('[F#123] [F#11] [F#12] [F#13] P3: ! forms are tried longest first and committed', () => {
    expect(rolled('2d6!!!', [6, 1, 2, 3]).pool).toEqual([8, 1])
    expectRejected('4d6!!p')
    expectRejected('4d6!!s{4}')
    expect(rolled('4d6!R{<3}', [1, 3, 6, 2, 5, 4, 3]).pool).toEqual([4, 3, 6, 3, 5])
    expectAccepted('1d20!RR{<3}')
  })

  test('[F#124] [F#126] P4: a sign before a die core starts a die expression; before digits it is arithmetic', () => {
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

  test('[F#125] digits followed by a die marker begin a die core; digits alone are a number', () => {
    expect(
      rolled('2+3d6', [
        [1, 6],
        [2, 6],
        [3, 6]
      ]).total
    ).toBe(8)
    expect(rolled('1d6+36', [1]).result.rolls).toHaveLength(1)
    expect(rolled('1d6+36', [1]).total).toBe(37)
  })

  test('[F#129] P7: ows is the only whitespace between tokens', () => {
    expect(rolled(' ( 1d6 + 2 ) * 2 ', [3]).total).toBe(10)
    expectRejected('1 d6')
    expectRejected('1d6 L')
  })

  test('[F#127] P5: more than one Count-family modifier is rejected', () => {
    expectRejected('4d6#{1}S{5}')
  })

  test('[F#128] [F#18] P6: a modifier appears once, unless it adds up or is the same flag', () => {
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

  test('[F#131] whitespace elsewhere is not derivable, and text holds no control characters', () => {
    expectRejected('2d6[\u0001]')
    expectRejected('2d6[a\tb]')
    expectRejected('d{a\nb}')
  })

  test('[F#22] [F#132] [F#24] P8: strings the grammar derives but the prose rejects', () => {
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

  test('[F#133] [F#134] P9: Foundry spellings only where no RDN modifier matches; x digits is a repeat at the end', () => {
    expect(rolled('4d6R{1}', [1, 2, 3, 4, 5]).pool).toEqual([5, 2, 3, 4])
    expect(rolled('2d6x2', [1, 2, 3, 4]).result.rolls).toHaveLength(2)
    expect(rolled('2d6x2+1', [2, 3, 4]).pool).toEqual([2, 3, 4])
    expectRejected('2d6x2[a]')
    expectAccepted('2d6[a]x2')
  })

  test('[F#182] each spelling becomes its RDN modifier, and min with max is one Cap, cs with df one Count', () => {
    expectAccepted('4d10min2max8')
    expectAccepted('4d10mi2ma8')
    expectAccepted('4d10cs>8df<2')
    expectRejected('4d10min2C{>8}')
    expectRejected('4d10cs>8F{2}')
  })

  test('[F#198] the Foundry forms the prose rejects', () => {
    ;[
      '1d6e7',
      '1d6ra7',
      '1d6!=7',
      '1d6!!=7',
      '1d6!p=7',
      '1d6x=7+1',
      '4dFcs',
      '2dcr',
      '2d101even',
      '10d10cs=8df1df2'
    ].forEach(expectRejected)
  })

  test('[F#30] [F#31] [F#138] [F#139] P10 examples', () => {
    expectSameRoll('4d6dl', '4d6L', [2, 5, 3, 6])
    expectSameRoll('4d6kh', '4d6K', [2, 5, 3, 6])
    expect(rolled('4d6kms{3}', [1, 4, 3, 6]).total).toBe(2)
    expectRejected('4d6kms3')
    expect(rolled('4d6dF{3}', [1, 4, 3, 6]).total).toBe(1 + 4 - 1 + 6)
  })
})
