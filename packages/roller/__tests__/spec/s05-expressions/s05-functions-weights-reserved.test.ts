/**
 * The features RDN 1.0.0 adds or changes: reserved characters and names
 * (Section 4.5), rounding functions (5.4), one-member pool groups (5.5),
 * weighted count (8.8.1), and the retirement of `**` and `gN`. Each title cites
 * the claim ids it backs; ../coverage.test.ts reads the citations.
 */
import { describe, expect, test } from 'bun:test'
import { roll } from '../../../src/roll'
import type { RollArgument } from '../../../src'
import { specText } from '../claims/registry'
import { expectAccepted, expectRejected, expectSameRoll, rolled } from '../support'

const SPEC = specText('v1.0.0')

describe('4.5 Reserved characters and names', () => {
  test('[4.5#1] [4.5#7] [4.5#8] [4.5#9] [4.5#12] [2#22] the spec keeps them for later versions and dialects', () => {
    expect(SPEC).toContain('### 4.5 Reserved Characters and Names')
    expect(SPEC).toContain('`@` will begin a reference to a value the host supplies')
    expect(SPEC).toContain('so a version that does so is a minor version')
  })

  test.each(['4d6a', '4d6b', '4d6i', '4d6j', '4d6n', '4d6q', '4d6t2', '4d6y'])(
    '[4.5#2] [4.5#3] a reserved letter at the start of a modifier is rejected: %s',
    expectRejected
  )

  test.each([
    '1d6@',
    '1d6$',
    '1d6&1',
    '1d6^2',
    '1d6~',
    '1d6|1',
    '1d6:',
    '1d6;',
    '1d6?',
    '1d6_',
    '@str+1d6'
  ])('[4.5#2] [4.5#4] a reserved symbol is rejected: %s', expectRejected)

  test.each(['g6', '3g6', '2d6**2', '1d6+2**3'])(
    '[4.5#5] [5.3#27] the retired forms are rejected: %s',
    expectRejected
  )

  test('[4.5#5] the notation that replaces them rolls as they did: 1dN!! and (…)*N', () => {
    // A geometric g6 summed a run of 6s: Compound on one d6 is that run.
    expect(rolled('1d6!!', [6, 6, 3]).total).toBe(15)
    expect(rolled('(2d6+3)*2', [2, 4]).total).toBe(18)
  })

  test.each(['max(1d6,3)', 'min(1d6)', 'sqrt(1d6)', 'foo(1d6)'])(
    '[4.5#6] a name before ( that is not a function is rejected: %s',
    expectRejected
  )

  test('[4.5#10] [4.5#11] [2#8] a dialect declaration the roller does not support is rejected', () => {
    expectRejected('caith:4d6k3')
    expectRejected('foundry:1d20')
  })

  test('[4.5#2] reserved characters are allowed inside annotation and face text', () => {
    expectAccepted('1d6[a@b$c]')
    expect(rolled('d{@,$}', [2]).pool).toEqual(['$'])
  })
})

describe('5.3 Arithmetic', () => {
  test('[5#1] [5.3#20] a notation is an expression followed by any repeat', () => {
    expect(rolled('1d6+2*3', [4]).total).toBe(10)
  })

  test('[5.3#18] to round down or up, use floor or ceil', () => {
    expect(rolled('(1d6-7)//2', [1]).total).toBe(-3)
    expect(rolled('floor((1d6-7)/2)', [1]).total).toBe(-3)
    expect(rolled('floor((1d6-8)/2)', [1]).total).toBe(-4)
    expect(rolled('ceil((1d6-8)/2)', [1]).total).toBe(-3)
  })

  test('[5.3#26] / outside a rounding function is rejected', () => {
    expectRejected('1d6/2')
    expectRejected('(1d6/2)')
    expectRejected('abs(1d6/2)')
  })
})

describe('5.4 Functions', () => {
  test('[5.4#1] [5.4#2] [5.4#7] a function is a name, (, an arithmetic expression and )', () => {
    expect(SPEC).toContain('RDN has four functions')
    expect(rolled('floor(1d6+2*3)', [4]).total).toBe(10)
  })

  test('[5.4#3] floor is the greatest integer not above x', () => {
    expect(rolled('floor(1d6/2)', [5]).total).toBe(2)
    expect(rolled('floor((1d6-6)/4)', [1]).total).toBe(-2)
  })

  test('[5.4#4] ceil is the least integer not below x', () => {
    expect(rolled('ceil(1d6/2)', [5]).total).toBe(3)
    expect(rolled('ceil((1d6-6)/4)', [1]).total).toBe(-1)
  })

  test('[5.4#5] round takes the nearest integer, halves away from zero', () => {
    expect(rolled('round(1d6/4)', [2]).total).toBe(1)
    expect(rolled('round(1d6/4)', [1]).total).toBe(0)
    expect(rolled('round((1d6-4)/4)', [2]).total).toBe(-1)
    expect(rolled('round(1d6/3)', [5]).total).toBe(2)
  })

  test('[5.4#6] abs is the absolute value', () => {
    expect(rolled('abs(1d6-4)', [1]).total).toBe(3)
    expect(rolled('abs(1d6-4)', [6]).total).toBe(2)
  })

  test('[5.4#8] [5.4#9] [5.4#10] / is exact division inside floor, ceil and round, and its parentheses', () => {
    expect(rolled('floor((1d20-10)/2)', [9]).total).toBe(-1)
    expect(rolled('(1d20-10)//2', [9]).total).toBe(0)
    expect(rolled('floor(1d6/2*3)', [1]).total).toBe(1)
    expect(rolled('floor(((1d6)/2)*3)', [1]).total).toBe(1)
    expect(rolled('round(1d6/4+1d6/4)', [1, 1]).total).toBe(1)
  })

  test('[5.4#11] a divisor of / written as 0 is rejected; one that evaluates to 0 is an error', () => {
    expectRejected('floor(1d6/0)')
    expect(() => rolled('floor(1d6/(1d2-1))', [1, 1])).toThrow()
  })

  test('[5.4#12] abs takes no /, but may hold a rounding function that does', () => {
    expectRejected('abs(1d6/2)')
    expect(rolled('abs(floor((1d6-6)/4))', [1]).total).toBe(2)
  })

  test('[5.4#13] function names are case-insensitive', () => {
    expectSameRoll('FLOOR(1d6/2)', 'floor(1d6/2)', [5])
    expectSameRoll('Abs(1d6-4)', 'abs(1d6-4)', [1])
  })

  test('[5.4#14] no whitespace between the name and (', () => {
    expectRejected('floor (1d6/2)')
    expectAccepted('floor( 1d6/2 )')
  })

  test('[5.4#15] a function is an operand like any other', () => {
    expect(rolled('floor(1d20/2)+3', [7]).total).toBe(6)
    expect(rolled('2*ceil(1d6/2)', [5]).total).toBe(6)
    expect(rolled('{floor(1d6/2),1}K', [6]).total).toBe(3)
  })

  test('[5.4#15] a die expression subtracted through a function is recorded as subtracted', () => {
    const arithmetic = (notation: RollArgument): string[] =>
      roll(notation).rolls.map(r => `${r.notation}:${r.parameters.arithmetic}`)
    expect(arithmetic('1d20-floor(1d6)')).toEqual(['1d20:add', '1d6:subtract'])
    expect(arithmetic('1d20-floor(1d6/2)')).toEqual(['1d20:add', '1d6:subtract'])
    expect(arithmetic('1d20-abs(1d6-4)')).toEqual(['1d20:add', '1d6:subtract'])
    expect(arithmetic('1d20+abs(1d6-4)')).toEqual(['1d20:add', '1d6:add'])
  })

  test('[5.4#16] no modifier after a function, and a function must hold or stand beside a die', () => {
    expectRejected('floor(1d6/2)L')
    expectRejected('floor(7/2)')
    expect(rolled('floor(7/2)+1d6', [1]).total).toBe(4)
  })

  test('[10.3#10] a function argument may be a fraction, but the value is an integer', () => {
    const { total } = rolled('round(1d6/3)', [4])
    expect(Number.isInteger(total)).toBe(true)
    expect(total).toBe(1)
  })
})

describe('5.5 Pool groups of one member', () => {
  test('[5.5#6] take no Keep and no Drop', () => {
    expectRejected('{4d6+2d8}K')
    expectRejected('{4d6+2d8}L')
    expectRejected('{4d6}kh')
  })

  test('[5.5#7] a Count on one is 1 when the total matches and 0 otherwise', () => {
    expect(rolled('{1d20+5}#{>=15}', [10]).total).toBe(1)
    expect(rolled('{1d20+5}#{>=15}', [9]).total).toBe(0)
  })
})

describe('5.6 Annotations and repeat', () => {
  test('[5.6#9] annotations come before any repeat', () => {
    expectAccepted('4d6L[strength]x6')
    expectRejected('4d6Lx6[strength]')
  })
})

describe('8.8.1 Weighted count', () => {
  test('[8.8.1#9] [8.8.1#10] [A#115] a condition may carry a weight *W', () => {
    expect(rolled('6d10#{>=7,10*2}', [10, 8, 3, 7, 10, 1]).total).toBe(6)
    expect(rolled('3d6#{6*3}', [6, 6, 1]).total).toBe(6)
  })

  test('[8.8.1#11] a die matching several conditions counts the largest weight once', () => {
    expect(rolled('2d10#{>=7*2,10*3}', [10, 7]).total).toBe(5)
    expect(rolled('2d10#{>=7,10*2,>=9*3}', [10, 7]).total).toBe(4)
  })

  test("[8.8.1#9] [8.8.1#11] a weighted bound narrower than its list's own stays in the record", () => {
    const result = roll('6d10#{>=7,>=9*2}')
    expect(result.rolls[0]?.notation).toBe('6d10#{>=7,>=9*2}')
    expect(rolled('6d10#{>=7,>=9*2}', [10, 9, 7, 3, 2, 1]).total).toBe(5)
  })

  test('[8.8.1#12] in deduct mode a failure takes away its weight', () => {
    expect(rolled('4d10#{>=7,<=1*2}', [10, 1, 8, 5]).total).toBe(0)
    expect(rolled('4d10#{>=7,<=1*2}', [10, 1, 1, 8]).total).toBe(-2)
    expect(rolled('4d10#{>=7,<=1}', [10, 1, 1, 8]).total).toBe(0)
  })

  test('[8.8.1#13] a weight anywhere else is rejected', () => {
    ;[
      '4d6S{7*2}',
      '4d6sf{1*2}',
      '4d6R{1*2}',
      '5d10cs>=7*2',
      '4d6D{1*2}',
      '4d6C{>5*2}',
      '4d6#{6*0}',
      '5d10cf<2*2',
      '5d10>=7*2'
    ].forEach(expectRejected)
    // After a spelling of anything but Count, `*` multiplies
    expect(rolled('4d6r<2*2', [3, 4, 5, 6]).total).toBe(36)
    expect(rolled('1d20ms>=10*2', [15]).total).toBe(10)
  })

  test('[8.8.1#14] weighted counting is a Level 4 feature', () => {
    expect(SPEC).toMatch(/\| Weighted count +\| `#\{\.\.\.\*W\}` +\| 8\.8\.1 +\| 4 +\|/)
  })
})

describe('Roller throws on what it does not accept', () => {
  test('[5.4#11] a zero divisor at roll time throws', () => {
    expect(() => roll('floor(1d6/(1d1-1))')).toThrow()
  })
})

describe('Other claims RDN 1.0.0 restates', () => {
  test('[4#1] [4.4#3] [4.4#6] Section 4 splits notation into tokens, and its rules with Section 9 and Appendix A settle overlaps', () => {
    expect(SPEC).toContain('## 4. Lexical Structure')
    expect(SPEC).toContain('**Disambiguation rules:**')
    expect(rolled('4d6S{3}', [3, 4, 1, 2]).total).toBe(2)
    expect(rolled('4d6sa', [3, 4, 1, 2]).pool).toEqual([1, 2, 3, 4])
  })

  test('[4.1#9] [12#13] annotation and face text are kept as written, as untrusted data', () => {
    expect(rolled('1d6[<script>]', [2]).result.rolls[0]?.label).toBe('<script>')
  })

  test('[6#1] [6#2] a die core names a type and a quantity; the aliases roll as their primitive', () => {
    expectSameRoll('2d%', '2d100', [42, 7])
    expect(rolled('3d6', [1, 2, 3]).pool).toHaveLength(3)
  })

  test('[6.3#3] a draw die has sequential integer faces', () => {
    const pool = roll('6DD6').rolls[0]?.rolls ?? []
    expect([...pool].sort()).toEqual([1, 2, 3, 4, 5, 6])
  })

  test('[6.8#13] a die with string faces takes no modifier', () => {
    expectRejected('2d{a,b}L')
    expectRejected('2d{a,b}!')
    expectAccepted('2d{a,b}[label]')
  })

  test('[8.6.2#2] Keep is an alias of Drop', () => {
    expectSameRoll('4d6K3', '4d6L', [2, 5, 3, 6])
    expectSameRoll('4d6kl', '4d6H3', [2, 5, 3, 6])
  })

  test('[8.8.3#2] F{N} is #{<=N}', () => {
    expectSameRoll('5d10F{3}', '5d10#{<=3}', [8, 3, 10, 1, 2])
  })

  test('[10#2] Section 13 discusses the threats the limits address', () => {
    expect(SPEC).toContain('### 13.1 Resource Exhaustion')
  })

  test('[12#14] [12#15] step descriptions are English protocol strings', () => {
    const description = roll('4d6L', { randomFn: () => 0.5 }).rolls[0]?.steps.map(
      s => s.description
    )
    expect(description).toEqual(['Roll 4 6-sided dice', 'Drop the lowest die'])
  })

  test('[B#1] [B#2] [B#31] [B#32] Appendix B classifies every modifier by stage and verb; arithmetic and die aliases sit elsewhere', () => {
    const appendix = SPEC.slice(SPEC.indexOf('## Appendix B'), SPEC.indexOf('## Appendix C'))
    ;['**Clamp**', '**Map**', '**Substitute**'].forEach(v => expect(appendix).toContain(v))
    ;['Cap', 'Reroll', 'Explode', 'Keep', 'Count', 'Sort'].forEach(m =>
      expect(appendix).toContain(m)
    )
    expect(appendix).toContain('Minus is an alias of Plus')
  })
})
