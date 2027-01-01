/**
 * Appendix F: each ABNF rule and prose constraint, checked by notations the
 * rule derives (accepted) and notations it does not (rejected).
 */
import { describe, expect, test } from 'bun:test'
import { specText } from '../claims/registry'
import { expectAccepted, expectRejected, expectSameRoll, rolled } from '../support'

const SPEC = specText('v1.0.0')
const ABNF = SPEC.slice(SPEC.indexOf('```abnf'), SPEC.indexOf('```', SPEC.indexOf('```abnf') + 3))

/** [claims, notations the rule derives, notations it does not]. */
const RULES: readonly (readonly [string, readonly string[], readonly string[]])[] = [
  ['[A#42] rdn-input = expression *repeat', ['2d6', '2d6x3', '2d6x2x3'], ['x3', '2d6x0']],
  [
    '[A#43] expression = [sign ows] term *( ows add-op ows term )',
    ['-1d6', '+1d6+2d8', '1d20-1d4', '- 1d6 + 2'],
    ['1d6 1d8', '1d6++1d8']
  ],
  ['[A#44] term = factor *( ows mul-op ows factor )', ['2*1d6', '1d6*1d4//2%3'], ['1d6**1d4']],
  [
    '[A#45] factor = die-expression / number-operand / group-paren / function / pool-group',
    ['1d6', '2+1d6', '(1d6)', 'floor(1d6/2)', '{1d6,1d8}'],
    ['1d6+[a]']
  ],
  [
    '[A#46] group-paren = "(" ows expression ows ")"',
    ['(1d6+2)*2', '( 1d6 )'],
    ['()', '(1d6', '1d6)']
  ],
  ['[A#47] number-operand = non-neg-integer [annotation]', ['1d6+2[str]', '2+1d6'], ['1d6+[a]2']],
  ['[A#48] sign = "+" / "-"', ['+1d6', '-1d6+2'], ['*1d6', '++1d6']],
  ['[A#49] add-op = "+" / "-"', ['1d6+1d4', '1d6-1d4'], ['1d6/1d4']],
  [
    '[A#54] function = round-fn / abs-fn',
    ['floor(1d6/2)', 'abs(1d6-4)'],
    ['max(1d6,3)', 'min(1d6)']
  ],
  [
    '[A#55] round-fn = ( %i"floor" / %i"ceil" / %i"round" ) "(" ows frac-expression ows ")"',
    ['floor(1d6/2)', 'CEIL( 1d6/2 )', 'Round(1d6/4)'],
    ['floor 1d6', 'floor(1d6/2', 'floor()', 'floor (1d6/2)']
  ],
  [
    '[A#56] abs-fn = %i"abs" "(" ows expression ows ")"',
    ['abs(1d6-4)', 'ABS(abs(1d6-4))', 'abs(floor(1d6/2))'],
    ['abs(1d6/2)', 'abs 1d6', 'abs()']
  ],
  [
    '[A#57] frac-expression = [sign ows] frac-term *( ows add-op ows frac-term )',
    ['floor(-1d6/2)', 'floor(1d6/2+1d4/3)', 'floor(1d6 / 2 - 1)'],
    ['floor(1d6/2+)', 'floor(1d6++2)']
  ],
  [
    '[A#58] frac-term = frac-factor *( ows ( mul-op / div-op ) ows frac-factor )',
    ['floor(1d6/2*3)', 'floor(1d6*3/2)', 'floor(1d6//2/2)', 'floor(1d6%4/3)'],
    ['floor(1d6//)', 'floor(1d6**2)']
  ],
  [
    '[A#59] frac-factor = die-expression / number-operand / function / pool-group / "(" ows frac-expression ows ")"',
    [
      'floor(1d6/2)',
      'floor(7/2)+1d6',
      'floor(round(1d6/4)/2)',
      'floor({1d6,1d8}K/2)',
      'floor((1d6-1)/2)'
    ],
    ['floor({1d6/2,1d8}K/2)', 'floor([a]/2)']
  ],
  ['[A#60] div-op = "/"', ['floor(1d6/2)'], ['1d6/2', '(1d6/2)', '{1d6/2,1d8}']],
  ['[A#50] mul-op = "*" / "//" / "%"', ['1d6*1d4', '1d6//2', '1d6%2'], ['1d6/2', '1d6^2']],
  [
    '[A#51] ows = *( %x20 / %x09 / %x0A / %x0D )',
    ['2d6 + 1', '2d6\t+1', '2d6\n+\r1'],
    ['2d6\u00A0+1', '2d6\uFEFF+1']
  ],
  [
    '[A#52] die-expression = die-core *( modifier / annotation )',
    ['4d6L[a]+2', '4d6[a]L+2', '4d6L+2[a]'],
    ['4d6+2L', '4d6+2[a]L']
  ],
  [
    '[A#61] [A#62] pool-group = "{" ows expression *( ows "," ows expression ) ows "}" *group-filter [group-count]',
    ['{1d6,1d8}', '{ 4d6L , 3d8+1 }K', '{1d6,1d8}kh#{>3}'],
    ['{}', '{1d6,}', '{1d6,1d8} K']
  ],
  [
    '[A#63] group-filter = mod-keep / mod-keep-lowest / mod-drop-lowest / mod-drop-highest / alt-drop',
    ['{1d6,1d8,1d10}K', '{1d6,1d8}kl', '{1d6,1d8}L', '{1d6,1d8}H', '{1d6,1d8}dl'],
    ['{1d6,1d8}!', '{1d6,1d8}R{1}']
  ],
  [
    '[A#64] group-count = mod-count / alt-count-group / alt-target',
    ['{1d6,1d8}#{>3}', '{1d6,1d8}>=3'],
    ['{1d6,1d8}#{>3}#{<2}']
  ],
  [
    '[A#65] alt-count-group = ( %i"cs" / %i"cf" ) bare-condition',
    ['{1d6,1d8}cs>3', '{1d6,1d8}CF<2'],
    ['{1d6,1d8}cs']
  ],
  [
    '[A#67] die-core is one of the eight die types',
    ['3DD6', '4dF', '4dc', 'z6', 'd{a}', 'd%', '3d6'],
    ['3x6', '3q6', '2g6']
  ],
  [
    '[A#68] standard-die = [quantity] %i"d" positive-integer',
    ['d6', '3d6', '3D6'],
    ['3d', '3d0', 'dd']
  ],
  [
    '[A#69] custom-faces-die = [quantity] %i"d" "{" face-list "}"',
    ['d{a}', '2D{a,b}'],
    ['d{', 'd{a']
  ],
  ['[A#70] face-list = face-value *( "," face-value )', ['d{a,b,c}'], ['d{a,,b}', 'd{,}']],
  [
    '[A#71] [A#72] [A#73] [A#23] [P7] face-value: text with inner spaces, trimmed spaces around it',
    ['d{ a b }', 'd{a b}'],
    ['d{ }', 'd{a,  }']
  ],
  ['[A#74] face-text: a text character but space, "," and "}"', ['d{#!~}', 'd{é}'], ['d{a}b}']],
  [
    '[A#75] draw-die = [quantity] %i"dd" positive-integer',
    ['DD6', '3dd6', '3Dd6'],
    ['3DD', '3DD0']
  ],
  ['[A#76] percentile-die = [quantity] %i"d" "%"', ['d%', '3D%'], ['d%%', 'd%1']],
  [
    '[A#77] fate-die = [quantity] %i"dF" ["." ("1" / "2")]',
    ['dF', '4df', 'dF.1', 'dF.2'],
    ['dF.3', 'dF.', 'dF.0']
  ],
  ['[A#78] coin-die = [quantity] %i"dc"', ['dc', '4DC'], ['0dc', 'dcc2c']],
  ['[A#79] zero-bias-die = [quantity] %i"z" positive-integer', ['z6', '3Z6'], ['z', 'z0']],
  ['[A#80] quantity = positive-integer', ['1d6', '10d6'], ['0d6', '01d6']],
  ['[A#82] condition-block = "{" condition-list "}"', ['4d6R{1}'], ['4d6R1}', '4d6R{1']],
  [
    '[A#83] condition-list = condition *( "," condition )',
    ['4d6D{1,2,>5}'],
    ['4d6D{1,}', '4d6D{}']
  ],
  [
    '[A#84] condition = [comparison-op] non-neg-integer',
    ['4d6D{0}', '4d6D{>=3}'],
    ['4d6D{>=}', '4d6D{a}']
  ],
  [
    '[A#85] comparison-op = ">=" / "<=" / ">" / "<" / "="',
    ['4d6D{>=3}', '4d6D{<=3}', '4d6D{>3}', '4d6D{<3}', '4d6D{=3}'],
    ['4d6D{!=3}', '4d6D{=<3}', '4d6D{==3}']
  ],
  [
    '[A#87] modifier: every alternative is a modifier',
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
  ['[A#89] mod-cap = %i"C" condition-block', ['4d6C{>5}', '4d6c{<2}'], ['4d6C>5', '4d6C{}']],
  [
    '[A#90] [A#91] mod-replace and replace-list',
    ['4d6V{1=2}', '4d6v{1=2,3=4}'],
    ['4d6V{}', '4d6V{1=2,}']
  ],
  [
    '[A#92] replace-pair = [replace-op] non-neg-integer "=" non-neg-integer',
    ['4d6V{>3=6}', '4d6V{1=0}'],
    ['4d6V{1=}', '4d6V{=3}']
  ],
  [
    '[A#93] replace-op = ">=" / "<=" / ">" / "<"',
    ['4d6V{>=3=6}', '4d6V{<=3=6}', '4d6V{>3=6}', '4d6V{<3=6}'],
    ['4d6V{=3=6}']
  ],
  [
    '[A#95] mod-reroll = %i"R" condition-block [positive-integer]',
    ['4d6R{1}', '4d6r{1}2'],
    ['4d6R{1}0', '4d6R{}']
  ],
  [
    '[A#96] mod-reroll-once = %i"ro" condition-block',
    ['4d6ro{1}', '4d6RO{1}'],
    ['4d6ro{}', '4d6ro{1}1']
  ],
  ['[A#97] mod-explode = "!" [condition-block]', ['4d6!', '4d6!{>4}'], ['4d6!{}']],
  [
    '[A#98] mod-explode-once = "!" %i"o" [condition-block]',
    ['4d6!o', '4d6!O{>4}'],
    ['4d6!o{}', '4d6!o2']
  ],
  [
    '[A#99] mod-explode-limit = "!" positive-integer [condition-block]',
    ['4d6!2', '4d6!3{>4}'],
    ['4d6!0', '4d6!02']
  ],
  [
    '[A#100] mod-compound = "!!" [non-neg-integer / condition-block]',
    ['4d6!!', '4d6!!3', '4d6!!0', '4d6!!{>4}'],
    ['4d6!!3{>4}']
  ],
  [
    '[A#101] mod-penetrate = "!" %i"p" [non-neg-integer / condition-block]',
    ['4d6!p', '4d6!P2', '4d6!p{>4}'],
    ['4d6!p2{>4}']
  ],
  [
    '[A#102] mod-explode-seq = "!" %i"s" "{" sides-list "}"',
    ['4d6!s{4,8}', '4d6!S{4}'],
    ['4d6!s{}', '4d6!s4']
  ],
  ['[A#103] mod-inflation = "!" %i"i"', ['4d6!i', '4d6!I'], ['4d6!i{4}']],
  ['[A#104] mod-reduction = "!" %i"r"', ['4d6!r', '4d6!R'], []],
  ['[A#105] mod-wild-die = %i"W"', ['4d6W', '4d6w'], ['4d6W2']],
  [
    '[A#106] mod-unique = %i"U" ["{" non-neg-integer *("," non-neg-integer) "}"]',
    ['4d6U', '4d6u{1,2}'],
    ['4d6U{}', '4d6U{>1}']
  ],
  ['[A#107] mod-drop-lowest = %i"L" [non-neg-integer]', ['4d6L', '4d6l2', '4d6L0'], []],
  ['[A#108] mod-drop-highest = %i"H" [non-neg-integer]', ['4d6H', '4d6h2', '4d6H0'], []],
  ['[A#109] mod-drop-conditional = %i"D" condition-block', ['4d6D{1}', '4d6d{>5}'], ['4d6D{}']],
  [
    '[A#110] mod-keep = %i"K" [%i"H"] [positive-integer]',
    ['4d6K', '4d6k2', '4d6KH', '4d6kh2'],
    ['4d6K0']
  ],
  ['[A#111] mod-keep-lowest = %i"kl" [positive-integer]', ['4d6kl', '4d6KL2'], ['4d6kl0']],
  ['[A#112] mod-keep-middle = %i"km" [positive-integer]', ['6d6km', '6d6KM2'], ['6d6KM0']],
  ['[A#114] mod-count = "#" condition-block', ['4d6#{>3}'], ['4d6#>3', '4d6#{}']],
  [
    '[A#116] mod-count-successes = %i"S" "{" non-neg-integer ["," non-neg-integer] "}"',
    ['4d6S{5}', '4d6s{5,1}'],
    ['4d6S{>5}', '4d6S{5,1,2}']
  ],
  [
    '[A#117] mod-count-failures = %i"F" "{" non-neg-integer "}"',
    ['4d6F{2}', '4d6f{2}'],
    ['4d6F{2,3}', '4d6F{<2}']
  ],
  [
    '[A#118] mod-subtract-failures = %i"sf" condition-block',
    ['4d6sf{<3}', '4d6SF{1,2}'],
    ['4d6sf{}']
  ],
  ['[A#119] mod-deduct-failures = %i"df" condition-block', ['4d6df{=1}', '4d6DF{<2}'], ['4d6df{}']],
  [
    '[A#120] [A#32] mod-coin-call = %i"c" [non-neg-integer], only on a coin-die',
    ['4dcc', '4dcC0', '4dcc1'],
    ['4d6c1', '4dcc1c1', '4dcc1#{1}']
  ],
  [
    '[A#121] mod-margin-of-success = %i"ms" "{" non-neg-integer "}"',
    ['1d20ms{5}', '1d20MS{0}'],
    ['1d20ms{}', '1d20ms{>5}']
  ],
  [
    '[A#122] mod-margin-below = %i"ms" "{" ( "<=" / "<" ) non-neg-integer "}"',
    ['1d20ms{<15}', '1d20MS{<=15}'],
    ['1d20ms{<}', '1d20ms{<15,3}']
  ],
  [
    '[A#124] mod-alt: drop, reroll, x, clamp, count, ms, xo, x-limit, sf, ro, e, ra, compare, p, s and target spellings',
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
    '[A#125] bare-condition = [comparison-op] non-neg-integer',
    ['4d10r<3', '4d10r3', '4d10cs>=8'],
    ['4d10r<']
  ],
  [
    '[A#126] alt-drop = ( %i"dh" / %i"dl" / %i"ph" / %i"pl" / %i"d" ) [non-neg-integer]',
    ['4d10dh', '4d10DL2', '4d10d', '4d10d2', '4d10ph', '4d10PL2'],
    []
  ],
  [
    '[A#128] alt-reroll = ( %i"rr" / %i"r" ) [bare-condition]',
    ['4d10rr', '4d10RR<3', '4d10r', '4d10r=2'],
    []
  ],
  ['[A#137] alt-x = %i"x" [bare-condition]', ['4d10x+1', '4d10X>8+1', '4d10x=10+1'], []],
  [
    '[A#138] alt-clamp = ( %i"min" / %i"max" / %i"mi" / %i"ma" ) non-neg-integer',
    ['4d10min2', '4d10MAX8', '4d10mi2', '4d10MA8'],
    ['4d10min', '4d10max']
  ],
  [
    '[A#139] alt-count = ( %i"cs" / %i"cf" / %i"df" ) [bare-condition] / %i"even" / %i"odd"',
    ['4d10cs', '4d10CF<3', '4d10cs>8df<2', '4d10even', '4d10ODD'],
    []
  ],
  ['[A#140] alt-ms = %i"ms" bare-condition', ['1d20ms5', '1d20ms>=5'], ['1d20ms']],
  ['[A#141] alt-x-once = %i"xo" [bare-condition]', ['4d10xo', '4d10XO>8'], ['4d10xo>']],
  [
    '[A#142] alt-x-limit = %i"x" positive-integer comparison-op non-neg-integer',
    ['4d10x5=10', '4d10x2>8'],
    ['4d10x0=10', '4d10x5=']
  ],
  ['[A#143] alt-sf = %i"sf" [bare-condition]', ['4d10sf', '4d10sf<3', '4d10SF2'], ['4d10sf<']],
  ['[A#145] repeat = %i"x" positive-integer', ['2d6x2', '2d6X3'], ['2d6x0', '2d6x02']],
  ['[A#146] mod-sort = %i"sa" / %i"sd"', ['4d6sa', '4d6SD'], ['4d6sb']],
  ['[A#127] alt-drop-match = %i"p" bare-condition', ['4d6p<3', '4d6P6'], ['4d6p', '4d6p<']],
  ['[A#129] alt-reroll-once = %i"ro" [bare-condition]', ['4d6ro', '4d6RO<3', '4d6ro2'], ['4d6ro<']],
  ['[A#130] alt-e = %i"e" bare-condition', ['4d6e6', '4d6E>4'], ['4d6e', '4d6e>']],
  ['[A#131] alt-ra = %i"ra" bare-condition', ['4d6ra6', '4d6RA>=5'], ['4d6ra', '4d6ra<']],
  [
    '[A#132] alt-explode-compare = "!" comparison-op non-neg-integer',
    ['4d6!>4', '4d6!=6', '4d6!<=1'],
    ['4d6!<>3', '4d6!>']
  ],
  [
    '[A#133] alt-compound-compare = "!!" comparison-op non-neg-integer',
    ['4d6!!>4', '4d6!!=6'],
    ['4d6!!>']
  ],
  [
    '[A#134] alt-penetrate-compare = "!" %i"p" comparison-op non-neg-integer',
    ['4d6!p>4', '4d6!P>=5'],
    ['4d6!p>']
  ],
  ['[A#135] alt-sort = %i"s"', ['4d6s', '4d6S+1'], []],
  [
    '[A#136] alt-target = ( ">=" / "<=" / ">" / "<" / "=" ) non-neg-integer',
    ['4d6>=4', '4d6<3', '4d6=6', '4d6>4', '4d6<=2'],
    ['4d6>=', '4d6=>4']
  ],
  [
    '[A#147] [A#148] annotation: one or more characters but "]"',
    ['2d6[a]', '2d6[ ]', '2d6[a b]'],
    ['2d6[]', '2d6[a]]']
  ],
  [
    '[A#149] text-non-ascii: the Unicode Assignables above ASCII, less U+2028 and U+2029',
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
  ['[A#151] positive-integer = %x31-39 *DIGIT', ['1d6', '19d6'], ['0d6', '09d6']],
  ['[A#152] non-neg-integer = 1*DIGIT', ['2d6+0', '2d6+007'], ['2d6+a']],
  [
    '[A#153] sides-list = positive-integer *( "," positive-integer )',
    ['4d6!s{4,6,8}'],
    ['4d6!s{4,0}', '4d6!s{4,}']
  ],
  ['[A#154] [A#2] DIGIT is %x30-39', ['2d6+0123456789'], ['2d6+\u0661', '2d6+\uFF11']]
]

describe('Appendix F: ABNF rules', () => {
  test.each(RULES)('%s', (_, accepted, rejected) => {
    accepted.forEach(expectAccepted)
    rejected.forEach(expectRejected)
  })

  test('[A#40] [A#41] [A#53] [A#61] [A#66] [A#81] [A#86] [A#88] [A#94] [A#113] [A#123] [A#144] [A#150] the grammar is grouped under its section comments, in order', () => {
    const headings = [
      ';; Top Level',
      ';; Functions (5.4)',
      ';; Pool Groups (5.5)',
      ';; Core Die Types',
      ';; Conditions (7)',
      ';; Modifiers',
      ';; Value shaping (8.4)',
      ';; Rerolls, drops and explosions (8.5 to 8.7)',
      ';; Counting and margins (8.8, 8.9)',
      ';; Alternative spellings',
      ';; Non-Modifier Features',
      ';; Numeric Primitives'
    ]
    const positions = headings.map(h => ABNF.indexOf(h))
    positions.forEach(p => expect(p).toBeGreaterThan(-1))
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    expect(ABNF).toContain('RANDSUM Dice Notation (RDN) 1.0.0')
    expect(ABNF.search(/mod-cap\s+=/)).toBeGreaterThan(ABNF.indexOf(';; Value shaping'))
    expect(ABNF.search(/mod-count\s+=/)).toBeGreaterThan(ABNF.indexOf(';; Counting and margins'))
  })

  test('[A#1] [A#3] [A#4] alphabetic literals use %i, so letters match in either case; terminals are code points', () => {
    expect(ABNF.replace(/;.*$/gm, '')).not.toMatch(/(?<![%i])"[A-Za-z]+"/)
    expectSameRoll('4D6KH2', '4d6kh2', [2, 5, 3, 6])
    expectAccepted('2d6[🐉]')
  })

  test('[A#5] the grammar describes input with its ends trimmed', () => {
    expectAccepted(' 2d6 ')
  })

  test('[A#6] [A#7] [A#33] P10: of overlapping tokens, the longest is taken', () => {
    expectSameRoll('4d6kh', '4d6K', [2, 5, 3, 6])
    expectSameRoll('4d10dl', '4d10L', [7, 1, 9, 2])
    expectSameRoll('4d10rr', '4d10R{1}', [1, 2, 3, 4, 5])
    expectSameRoll('4d6ra6', '4d6!1{6}', [6, 2, 6, 3, 5])
    expectSameRoll('4d6pl', '4d6L', [2, 5, 3, 6])
    expectSameRoll('4d10max8mi3', '4d10C{<3,>8}', [7, 1, 9, 2])
  })

  test('[A#38] 4d6!>4 is Explode on more than 4, never ! then a Count', () => {
    expectSameRoll('4d6!>4', '4d6!{>4}', [5, 2, 6, 3, 1, 2])
  })

  test('[A#8] P1: S{ is Count Successes, Sa and Sd are Sort, sf is Subtract Failures, s alone sorts', () => {
    expect(rolled('4d6S{5}', [5, 6, 1, 2]).total).toBe(2)
    expect(rolled('4d6Sa', [5, 6, 1, 2]).pool).toEqual([1, 2, 5, 6])
    expect(rolled('4d6s', [5, 6, 1, 2]).pool).toEqual([1, 2, 5, 6])
    expectSameRoll('4d6sf<2', '4d6sf{<2}', [5, 6, 1, 2])
  })

  test('[A#9] [A#10] P2: / divides only within floor, ceil or round; ** and / elsewhere are rejected', () => {
    expect(rolled('floor(1d6/4)', [6]).total).toBe(1)
    expect(rolled('round((1d6)/4)', [2]).total).toBe(1)
    ;['2d6**2', '2d6+1**2', '2d6***2', '1d6/2', 'abs(1d6/2)', '(1d6)/2', '{1d6/2,1}K'].forEach(
      expectRejected
    )
  })

  test('[A#39] P11: equal precedence groups to the left, and / binds as * does', () => {
    expect(rolled('floor(1d20/2*3)', [5]).total).toBe(7)
    expect(rolled('floor(1d20*3/2)', [5]).total).toBe(7)
    expect(rolled('floor(1d6+6/4)', [2]).total).toBe(3)
    expect(rolled('1d20-5-2', [10]).total).toBe(3)
  })

  test('[A#11] [A#12] [A#13] [A#14] P3: ! forms are tried longest first and committed', () => {
    expect(rolled('2d6!!!', [6, 1, 2, 3]).pool).toEqual([8, 1])
    expectRejected('4d6!!p')
    expectRejected('4d6!!s{4}')
    expect(rolled('4d6!R{<3}', [1, 3, 6, 2, 5, 4, 3]).pool).toEqual([4, 3, 6, 3, 5])
    expectAccepted('1d20!RR{<3}')
  })

  test('[A#15] [A#17] P4: a sign before a die core starts a die expression; before digits it is arithmetic', () => {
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

  test('[A#16] digits followed by a die marker begin a die core; digits alone are a number', () => {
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

  test('[A#22] P7: ows is the only whitespace between tokens', () => {
    expect(rolled(' ( 1d6 + 2 ) * 2 ', [3]).total).toBe(10)
    expectRejected('1 d6')
    expectRejected('1d6 L')
  })

  test('[A#18] P5: more than one Count-family modifier is rejected', () => {
    expectRejected('4d6#{1}S{5}')
  })

  test('[A#19] [A#20] P6: a modifier appears once, unless it adds up or is the same flag', () => {
    expectRejected('4d6!s{4}!i')
    expectRejected('4d6!i!r')
    expectRejected('4d6!{>4}!')
    expectAccepted('4d6LL')
    expectAccepted('4d6!!')
    expectAccepted('2d6+1+1')
  })

  test('[A#21] one annotation, and not both Keep and Keep lowest', () => {
    expectRejected('2d6[a][b]')
    expectRejected('4d6K2kl')
  })

  test('[A#24] whitespace elsewhere is not derivable, and text holds no control characters', () => {
    expectRejected('2d6[\u0001]')
    expectRejected('2d6[a\tb]')
    expectRejected('d{a\nb}')
  })

  test('[A#25] [A#26] [A#27] P8: strings the grammar derives but the prose rejects', () => {
    ;[
      'g6L',
      '{4d6+2d8}K',
      '4d6R{1*2}',
      'floor(7/2)',
      'floor(1d6/0)',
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

  test('[A#28] [A#29] P9: Foundry spellings only where no RDN modifier matches; x digits is a repeat at the end', () => {
    expect(rolled('4d6R{1}', [1, 2, 3, 4, 5]).pool).toEqual([5, 2, 3, 4])
    expect(rolled('2d6x2', [1, 2, 3, 4]).result.rolls).toHaveLength(2)
    expect(rolled('2d6x2+1', [2, 3, 4]).pool).toEqual([2, 3, 4])
    expectRejected('2d6x2[a]')
    expectAccepted('2d6[a]x2')
  })

  test('[A#30] each spelling becomes its RDN modifier, and min with max is one Cap, cs with df one Count', () => {
    expectAccepted('4d10min2max8')
    expectAccepted('4d10mi2ma8')
    expectAccepted('4d10cs>8df<2')
    expectRejected('4d10min2C{>8}')
    expectRejected('4d10cs>8F{2}')
  })

  test('[A#31] the Foundry forms the prose rejects', () => {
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

  test('[A#34] [A#35] [A#36] [A#37] P10 examples', () => {
    expectSameRoll('4d6dl', '4d6L', [2, 5, 3, 6])
    expectSameRoll('4d6kh', '4d6K', [2, 5, 3, 6])
    expect(rolled('4d6kms{3}', [1, 4, 3, 6]).total).toBe(2)
    expectRejected('4d6kms3')
    expect(rolled('4d6dF{3}', [1, 4, 3, 6]).total).toBe(1 + 4 - 1 + 6)
  })
})
