/**
 * Claims about the document itself (its status, scope, conventions, terms and
 * references) and the security and privacy claims that bear on how the roller
 * treats text and randomness. Document claims are checked against the spec's
 * own text: a term it defines is used, a section it points to exists, a
 * reference it lists is cited.
 */
import { describe, expect, spyOn, test } from 'bun:test'
import { roll } from '../../../src/roll'
import type { DiceNotation } from '../../../src'
import { createSeededRandom } from '../../../src/random'
import { isDiceNotation } from '../../../src/validate'
import { specText } from '../claims/registry'
import { expectAccepted, expectRejected, expectSameRoll, rolled, rolledAtRandom } from '../support'

const SPEC = specText('v1.0.0')
const CONFORMANCE = specText('v1.0.0', 'conformance')
const GUIDE = specText('v1.0.0', 'guide')
const FRONT = /^---\n([\s\S]*?)\n---/.exec(SPEC)?.[1] ?? ''
const VERSION = /^version: (.+)$/m.exec(FRONT)?.[1] ?? ''
const BODY = SPEC.slice(SPEC.indexOf('## Abstract'))
const REFERENCES = SPEC.slice(SPEC.indexOf('## 15. References'), SPEC.indexOf('## Appendix A'))
const TEXT = BODY.replace(REFERENCES, '')

/** The text of the section whose heading starts with `heading`, up to the next heading of its level or above. */
function section(heading: string, text: string = SPEC): string {
  const start = text.indexOf(`${heading}`)
  if (start === -1) throw new Error(`no section ${heading}`)
  const level = /^#+/.exec(heading)?.[0].length ?? 2
  const rest = text.slice(start + heading.length)
  const end = rest.search(new RegExp(`\\n#{2,${level}} `))
  return end === -1 ? rest : rest.slice(0, end)
}

function hasSection(number: string): boolean {
  return new RegExp(`^#{2,6} ${number.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}[ .:]`, 'm').test(SPEC)
}

describe('Abstract and status', () => {
  test('[abstract#1] [1.1#3] [1.1#1] RDN is a text format people write and programs parse: 4d6 and 1d20+5', () => {
    expect(FRONT).toMatch(/title: RANDSUM Dice Notation$/m)
    expect(rolled('4d6', [1, 2, 3, 4]).total).toBe(10)
    expect(rolled('1d20+5', [10]).total).toBe(15)
  })

  test('[abstract#2] [1.2#4] RDN covers standard, listed-face and draw dice, coins, modifiers and arithmetic with functions and pool groups', () => {
    ;[
      '3d6',
      'd{a,b}',
      '3DD6',
      '3dc',
      '4d6C{>5}',
      '4d6V{1=2}',
      '4d6R{1}',
      '4d6!',
      '4d6L',
      '4d6K3',
      '4d6#{>3}',
      '1d8+4*2',
      '(1d8+4)*2',
      'floor(1d20/2)',
      '{1d6,1d8}K'
    ].forEach(expectAccepted)
  })

  test('[abstract#3] modifiers run in written order, pool modifiers before total modifiers', () => {
    expect(rolled('4d6L+1', [1, 2, 3, 4]).total).toBe(10)
  })

  test('[abstract#4] [abstract#5] [1.1#5] it accepts other tools\u2019 spellings, reserves room, and names its companion documents', () => {
    expect(rolled('4d6kh3', [1, 2, 3, 4]).total).toBe(9)
    expect(section('## Abstract')).toContain('[RDN-CONFORMANCE]')
    expect(section('## Abstract')).toContain('[RDN-IMPLEMENTERS]')
    expect(hasSection('4.5')).toBe(true)
    expect(SPEC).toContain('## Appendix C: Extensions, Dialects and the Registry')
  })

  test('[status#1] [status#2] [status#3] [status#4] [status#7] the version addresses name this version, its revision and the one before', () => {
    const revision = /^revision: (\d+)$/m.exec(FRONT)?.[1]
    expect(VERSION).toBe('1.0.0')
    expect(SPEC).toContain(`**This version:** https://notation.randsum.dev/v/${VERSION}/`)
    expect(SPEC).toContain(
      `**This revision:** https://notation.randsum.dev/v/${VERSION}/rev-${revision}/`
    )
    expect(SPEC).toContain('**Latest version:** https://notation.randsum.dev/')
    expect(SPEC).toContain('**Previous version:** https://notation.randsum.dev/v/0.15.0/')
    expect(SPEC).toContain(`This is version ${VERSION}.`)
  })

  test('[status#5] [status#6] a community specification, not on the Standards Track', () => {
    expect(FRONT).toMatch(/status: Community Specification/)
    expect(section('## Status of This Document')).toContain('not an Internet Standards Track')
  })

  test('[status#8] [1.4#6] Section 1.4 governs change and Appendix D lists every version', () => {
    expect(hasSection('1.4')).toBe(true)
    const history = SPEC.slice(SPEC.indexOf('## Appendix D: Document History'))
    ;['0.9.0', '0.15.0', VERSION].forEach(v => expect(history).toContain(`| ${v} |`))
  })

  test('[status#9] feedback goes to the specification repository', () => {
    expect(SPEC).toContain('https://github.com/RANDSUM/notation-spec/issues')
  })

  test('[status#10] [status#14] informative sections are marked, and the rest is normative', () => {
    ;[
      '## 3. Notation at a Glance (Informative)',
      '### 9.1 Spellings That Differ (Informative)',
      '## Appendix D: Document History (Informative)'
    ].forEach(h => expect(SPEC).toContain(h))
    expect(SPEC).toContain('## 8. Modifiers\n')
  })

  test('[status#11] [status#12] [status#13] [1.3#2] examples that say an input is valid or rejected hold', () => {
    // Every example of this kind in the spec is tested where it appears; these are a sample of each form.
    expectAccepted('4dF!{>0}')
    expectRejected('4d6!!p')
    expectRejected('4d6+2L')
  })
})

describe('1 Introduction', () => {
  test('[1.1#2] the same string can be valid in one tool and an error in another; RDN gives it one meaning', () => {
    expectSameRoll('5d10x10cs>=8', '5d10!{=10}#{>=8}', [10, 3, 8, 1, 9, 4])
  })

  test('[1.1#4] one meaning, a stated order and stated errors, so implementations can show they agree', () => {
    expect(hasSection('8.2')).toBe(true)
    expect(hasSection('10.4')).toBe(true)
    expect(SPEC).toContain('[RDN-CONFORMANCE]')
  })

  test.each([
    ['[1.2#1] [1.2#2] characters and tokens', '## 4. Lexical Structure'],
    ['[1.2#3] expressions', '## 5. Expressions'],
    ['[1.2#5] conditions', '## 7. Conditions'],
    ['[1.2#6] modifiers', '## 8. Modifiers'],
    ['[1.2#7] alternative spellings', '## 9. Alternative Spellings'],
    ['[1.2#8] errors and limits', '## 10. Errors and Limits'],
    ['[1.2#9] levels and the canonical form', '### 11.6 Canonical Form'],
    ['[1.2#10] the grammar', '## Appendix A: Formal Grammar (ABNF)'],
    ['[1.2#10] the classification', '## Appendix B: Classification of Modifiers']
  ])('%s: the scope names a section that exists', (_, heading) => {
    expect(SPEC).toContain(heading)
  })

  test('[1.2#11] [1.2#12] conformance and implementation advice are in the companion documents', () => {
    expect(CONFORMANCE).toContain('## C5. The Adapter Protocol')
    expect(CONFORMANCE).toContain('### C3.4 Spelling Profiles')
    expect(GUIDE).toContain('## 5. The Reference Implementation')
  })

  test('[1.2#13] behavior, not an API: the spec names no programming language construct as required', () => {
    expect(SPEC).not.toMatch(/MUST (?:export|expose|provide a function)/)
  })

  test('[1.3#1] BCP 14 key words are used only in capitals as key words', () => {
    expect(SPEC).toContain('[RFC2119] [RFC8174]')
    expect(TEXT).not.toMatch(/\b(?:must not|shall not|should not)\b/)
  })

  test('[1.3#3] where notation MUST NOT take a form, it is rejected', () => {
    expectRejected('4d6R{}')
  })

  test('[1.3#4] where notation MAY take a form, it is accepted', () => {
    ;['-1d6', '4d6D{>=7,<3}', '2d6*2+3', '4d6UU', '4d6ms{10}L', '2d%', 'ABS(1d6-4)'].forEach(
      expectAccepted
    )
  })

  test('[1.3#5] [1.3#6] [1.3#7] the document is complete alone, prose over grammar, document over files', () => {
    const conventions = section('### 1.3 Conventions')
    expect(conventions).toContain('complete without its companion files')
    expect(conventions).toContain('the prose governs')
    expect(conventions).toContain('this document governs and the file is corrected')
  })

  test('[1.3#8] a die expression, a notation and a pool', () => {
    const { result, total } = rolled('4d6L+2', [1, 2, 3, 4])
    expect(result.rolls).toHaveLength(1)
    expect(result.rolls[0]?.rolls).toEqual([2, 3, 4])
    expect(total).toBe(11)
  })

  test('[1.4#1] [1.4#3] this is version 1.0.0, and a claim names it', () => {
    expect(VERSION).toBe('1.0.0')
    expect(SPEC).toContain('This is version 1.0.0 of RANDSUM Dice Notation.')
    expect(CONFORMANCE).toMatch(/RDN 1\.0\.0/)
  })

  test('[1.4#2] versions follow semantic versioning: this version retires notation, so it is a major', () => {
    expect(VERSION).toMatch(/^\d+\.0\.0$/)
    expect(SPEC).toContain('**[SEMVER]**')
    expectRejected('g6')
    expectRejected('2d6**2')
  })

  test('[1.4#4] [1.4#5] a revision has its own address and never changes what notation means', () => {
    expect(SPEC).toContain('`/v/1.0.0/rev-N/`')
    expect(section('### 1.4 Versioning')).toContain(
      'A revision MUST NOT change what a notation means'
    )
  })

  test('[1.4#7] [1.4#8] [1.4#9] the roller has no extension mode or dialect: all it accepts is RDN', () => {
    expectRejected('4d6Q')
    expectRejected('1d20 adv')
    expectRejected('1d6@1')
  })

  test('the scope covers arithmetic expressions, parentheses and pool groups', () => {
    expect(rolled('(1d6+2)*2', [3]).total).toBe(10)
    expect(
      rolled('{1d6,1d8}K', [
        [3, 6],
        [5, 8]
      ]).total
    ).toBe(5)
  })
})

/** Glossary rows: the term, and a phrase the body must use it in. */
const TERMS: readonly (readonly [string, string])[] = [
  ['[2#2] Alias', 'alias'],
  ['[2#3] Alternative spelling', 'alternative spelling'],
  ['[2#4] Arithmetic', 'arithmetic'],
  ['[2#5] Condition', 'condition'],
  ['[2#6] Condition list', 'condition list'],
  ['[2#7] Count family', 'Count-family'],
  ['[2#8] Dialect', 'dialect'],
  ['[2#9] Die core', 'die core'],
  ['[2#10] Die expression', 'die expression'],
  ['[2#11] Die type', 'die type'],
  ['[2#12] Die value', 'die value'],
  ['[2#13] Face', 'face set'],
  ['[2#14] Macro', 'macro'],
  ['[2#15] Modifier', 'modifier'],
  ['[2#16] Notation', 'notation'],
  ['[2#17] Operand', 'operand'],
  ['[2#18] Phase', 'pool phase'],
  ['[2#19] Pool', 'pool'],
  ['[2#20] Pool group', 'pool group'],
  ['[2#21] Primitive', 'primitive'],
  ['[2#22] Reserved', 'reserved'],
  ['[2#23] Roll', 'roll'],
  ['[2#24] Total', 'total']
]

describe('2 Terminology', () => {
  test('[2#1] the terminology section defines the terms the spec uses', () => {
    expect(section('## 2. Terminology')).toContain('| **Total**')
  })

  test.each(TERMS)('%s is defined and used outside the table', (title, phrase) => {
    const term = title.replace(/^\[[^\]]+\] /, '')
    expect(section('## 2. Terminology')).toContain(`| **${term}**`)
    const outside = TEXT.replace(section('## 2. Terminology'), '').toLowerCase()
    expect(outside).toContain(phrase.toLowerCase())
  })

  test('[2#9] [2#10] [2#11] [2#12] [2#13] die cores, die expressions, die types, values and faces', () => {
    ;['4d6', 'd%', '3DD6', 'd{a,b}'].forEach(expectAccepted)
    expect(rolled('4d6L[a]', [1, 2, 3, 4]).result.rolls).toHaveLength(1)
    expect(rolled('d{a,b}', [2]).pool).toEqual(['b'])
  })

  test('[2#14] [2#21] Wild Die is the one macro', () => {
    expect(SPEC.match(/\|\s*Macro\s*\|/g)?.length ?? 0).toBeGreaterThan(0)
    expect(rolled('2d6W', [3, 1]).pool).toEqual([])
  })

  test('[2#15] [2#16] [2#23] a modifier follows its die core; a notation is expressions and a repeat; a roll is one evaluation', () => {
    expectRejected('L4d6')
    expect(rolledAtRandom('1d6+1d8x2').result.rolls).toHaveLength(4)
  })

  test('[2#5] [2#6] [2#7] [2#18] conditions, condition lists, the Count family and phases behave as defined', () => {
    expect(rolled('4d6#{>=5}', [5, 6, 1, 2]).total).toBe(2)
    expect(rolled('4d6#{>=5,1}', [5, 6, 1, 2]).total).toBe(3)
    expectRejected('4d6cs6S{3}')
    expectRejected('3d6+1L')
    expect(rolled('3d6L+1', [1, 2, 3]).total).toBe(6)
  })

  test('[2#8] [2#22] a dialect declaration and a reserved character are errors without extensions', () => {
    expectRejected('1d6&1')
    expectRejected('1d6$')
  })
})

describe('Cross-references', () => {
  test('[B#4] Keep counts the dice in the pool when it runs', () => {
    expect(rolled('4d6!K3', [6, 1, 2, 3, 4]).pool).toEqual([6, 3, 4])
  })
})

describe('References', () => {
  const entries = [...REFERENCES.matchAll(/^- \*\*\[([A-Z0-9-]+)\]\*\* (.*)$/gm)]

  test.each([
    '[15.1#1] RFC2119',
    '[15.1#2] RFC3629',
    '[15.1#3] RFC5234',
    '[15.1#4] RFC7405',
    '[15.1#5] RFC8174',
    '[15.1#6] RFC8259',
    '[15.1#7] RFC9839',
    '[15.1#8] UNICODE',
    '[15.2#1] AVRAE',
    '[15.2#2] DICEMAIDEN',
    '[15.2#3] FOUNDRYVTT',
    '[15.2#4] GNOLL',
    '[15.2#5] JSON-SCHEMA',
    '[15.2#6] KNUTH',
    '[15.2#7] RDN-CONFORMANCE',
    '[15.2#8] RDN-IMPLEMENTERS',
    '[15.2#9] RDN-REPO',
    '[15.2#10] RFC2277',
    '[15.2#11] RFC3552',
    '[15.2#12] RFC4086',
    '[15.2#13] RFC8126',
    '[15.2#14] ROLL20',
    '[15.2#15] RPGDICEROLLER',
    '[15.2#16] SEMVER',
    '[15.2#17] SOPHIESDICE',
    '[15.2#18] UAX9'
  ])('%s is listed with a https address and cited in the text', title => {
    const key = title.split(' ')[1] ?? ''
    const entry = entries.find(([, k]) => k === key)
    expect(entry, `${key} is listed`).toBeDefined()
    if (key !== 'KNUTH') expect(entry?.[2]).toMatch(/<https:\/\/[^>]+>/)
    // Core lists a few references that only its companions cite (RFC 8259, JSON Schema).
    const citing = [SPEC.replace(entry?.[0] ?? '', ''), CONFORMANCE, GUIDE].join('\n')
    expect(citing, `${key} is cited`).toContain(`[${key}]`)
  })

  test('[12#4] [13#1] Sections 12 and 13 follow RFC 2277 and RFC 3552', () => {
    expect(section('## 12. Internationalization Considerations')).toContain('[RFC2277]')
    expect(section('## 13. Security Considerations')).toContain('[RFC3552]')
  })

  test('[14#1] there are no IANA actions', () => {
    expect(section('## 14. IANA Considerations').replace(/-{3}/, '').trim()).toBe(
      'This document has no IANA actions.'
    )
  })
})

describe('12 and 13: text, randomness and privacy in the roller', () => {
  test("[12#11] a byte order mark is the reader's to remove; inside the notation it is an error", () => {
    expectRejected('\uFEFF1d6')
    expectAccepted('\uFEFF1d6'.slice(1))
  })

  test('[13#2] [13#3] [13.5#1] evaluating notation sends nothing anywhere', () => {
    const sent = spyOn(globalThis, 'fetch')
    try {
      roll('4d6L[secret]' as DiceNotation)
      expect(sent).not.toHaveBeenCalled()
    } finally {
      sent.mockRestore()
    }
  })

  test('[13#4] [13#5] [13#6] [13.6#2] untrusted notation of any shape is rejected or rolled within the limits', () => {
    ;['9'.repeat(400), `${'1d6+'.repeat(300)}1d6`, '[[2d6]]', '1d6'.padEnd(2000, '!')].forEach(
      n => {
        expect(() => roll(n as DiceNotation)).toThrow()
      }
    )
  })

  test('[13.3#1] [13.3#2] [13.3#3] [13.3#4] [13.3#5] [13.3#8] text comes back as the same text, never as markup or a command', () => {
    expect(rolled('1d6[<b>x</b>]', [3]).result.rolls[0]?.label).toBe('<b>x</b>')
    expect(rolled('d{$(rm -rf /),`id`}', [1]).pool).toEqual(['$(rm -rf /)'])
    expect(rolled('1d20[= 20 (natural)]', [3]).total).toBe(3)
  })

  test('[13.3#7] [13.3#9] [13.5#2] [13.5#3] the roller keeps the label apart from the pool and total and logs nothing', () => {
    const logs: unknown[] = []
    const original = console.log
    console.log = (...args: unknown[]) => logs.push(args)
    try {
      const { result } = rolled('1d6[Ser Bob of Elm St]', [4])
      expect(result.values).toEqual([4])
      expect(result.rolls[0]?.label).toBe('Ser Bob of Elm St')
    } finally {
      console.log = original
    }
    expect(logs).toEqual([])
  })

  test('[13.3#10] [13.3#11] [13.3#12] bidirectional format characters are allowed and kept as written', () => {
    const label = 'a\u202Eb\u2066c\u2069'
    expect(rolled(`1d6[${label}]`, [2]).result.rolls[0]?.label).toBe(label)
    expect(isDiceNotation('1d6[\u2068x\u2069]')).toBe(true)
  })

  test('[13.4#1] [13.4#2] [13.4#3] [13.4#4] a die is uniform over its faces with a pseudorandom source, by scaling, not remainder', () => {
    const random = createSeededRandom(5)
    const counts = [0, 0, 0, 0, 0, 0, 0]
    Array.from({ length: 6000 }).forEach(() => {
      const v = roll('1d7', { randomFn: random }).total ?? 0
      counts[v - 1] = (counts[v - 1] ?? 0) + 1
    })
    counts.forEach(c => expect(Math.abs(c / 6000 - 1 / 7)).toBeLessThan(0.025))
  })

  test('[13.4#5] [13.4#6] [13.4#7] the random source can be replaced, so a server can supply a CSPRNG', () => {
    const csprng = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32
    const { total } = roll('3d6', { randomFn: csprng })
    expect(total).toBeGreaterThanOrEqual(3)
  })

  test('[13.4#8] [13.4#9] [13.4#10] a caller who supplies the random function chooses every result; notation carries none', () => {
    expect(rolled('4d6', [6, 6, 6, 6]).total).toBe(24)
    expectRejected('4d6@seed=1')
  })
})
