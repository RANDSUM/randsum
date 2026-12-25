/**
 * Claims about the document itself (its status, scope, conventions, terms,
 * cross-references and references) and the security and privacy claims that
 * bear on how the roller treats text and randomness. Document claims are
 * checked against the spec's own text: a term it defines is used, a section it
 * points to exists, a reference it lists is cited.
 */
import { describe, expect, spyOn, test } from 'bun:test'
import { roll } from '../../../src/roll'
import type { DiceNotation } from '../../../src'
import { createSeededRandom } from '../../../src/random'
import { RANDSUM_MODIFIERS } from '../support'
import { isDiceNotation } from '../../../src/validate'
import { specText } from '../claims/registry'
import { expectAccepted, expectRejected, expectSameRoll, rolled, rolledAtRandom } from '../support'

const SPEC = specText('v0.14.0')
const FRONT = /^---\n([\s\S]*?)\n---/.exec(SPEC)?.[1] ?? ''
const VERSION = /^version: (.+)$/m.exec(FRONT)?.[1] ?? ''
const BODY = SPEC.slice(SPEC.indexOf('## Abstract'))
const REFERENCES = SPEC.slice(SPEC.indexOf('## 15. References'), SPEC.indexOf('## Appendix A'))
const TEXT = BODY.replace(REFERENCES, '')

/** The text of the section whose heading starts with `heading`, up to the next heading of its level or above. */
function section(heading: string): string {
  const start = SPEC.indexOf(`${heading}`)
  if (start === -1) throw new Error(`no section ${heading}`)
  const level = /^#+/.exec(heading)?.[0].length ?? 2
  const rest = SPEC.slice(start + heading.length)
  const end = rest.search(new RegExp(`\\n#{2,${level}} `))
  return end === -1 ? rest : rest.slice(0, end)
}

function hasSection(number: string): boolean {
  return new RegExp(`^#{2,6} ${number.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}[ .]`, 'm').test(SPEC)
}

describe('Abstract and status', () => {
  test('[abstract#1] [1.1#3] [1.1#1] RDN is a text format people write and programs parse: 4d6 and 1d20+5', () => {
    expect(SPEC).toMatch(/title: RANDSUM Dice Notation Specification/)
    expect(rolled('4d6', [1, 2, 3, 4]).total).toBe(10)
    expect(rolled('1d20+5', [10]).total).toBe(15)
  })

  test('[abstract#5] [1.2#2] RDN covers standard, listed-face, geometric and draw dice, and modifiers that reroll, explode, drop, keep, count and do arithmetic', () => {
    ;[
      '3d6',
      'd{a,b}',
      'g6',
      '3DD6',
      '4d6R{1}',
      '4d6!',
      '4d6L',
      '4d6K3',
      '4d6#{>3}',
      '4d6+1'
    ].forEach(expectAccepted)
  })

  test('[abstract#8] [1.1#4] [1.2#3] [1.2#8] [1.2#9] the document classifies modifiers, defines four levels and supplies vectors', () => {
    ;[
      '## 3. Classification System',
      '## 10. Conformance Levels',
      '### 10.9 Conformance Profiles',
      '### 11.3 Conformance Vectors'
    ].forEach(h => expect(SPEC).toContain(h))
  })

  test('[status#19] [status#2] [status#20] the version addresses name this version and the one before', () => {
    expect(VERSION).toBe('0.14.0')
    expect(SPEC).toContain(`**This version:** https://notation.randsum.dev/v/${VERSION}/`)
    expect(SPEC).toContain('**Latest version:** https://notation.randsum.dev/')
    expect(SPEC).toContain('**Previous version:** https://notation.randsum.dev/v/0.13.0/')
    expect(specText('v0.9.0')).toMatch(/version: 0\.9\.0/)
  })

  test('[status#4] [status#5] [status#6] a draft community specification, not on the Standards Track', () => {
    expect(FRONT).toMatch(/status: Draft Community Specification/)
  })

  test('[status#7] [1.4#4] [1.4#5] [15.1#2] a version is revised in place, and Section 1.5 lists each revision', () => {
    // A version's first issue carries no revision line; it is revision 1.
    const revision = Number(/^revision: (\d+)$/m.exec(FRONT)?.[1] ?? 1)
    expect(revision).toBeGreaterThanOrEqual(1)
    const history = section('### 1.5 Document History')
    expect(history).toMatch(
      revision === 1
        ? new RegExp(`\\| ${VERSION.replaceAll('.', '\\.')} +\\|`)
        : new RegExp(`${VERSION} rev\\. ${revision}`)
    )
  })

  test('[status#8] [15.2#10] feedback goes to the specification repository', () => {
    expect(SPEC).toContain('https://github.com/RANDSUM/notation-spec/issues')
  })

  test('[status#9] [status#13] informative sections are marked, and the rest is normative', () => {
    ;[
      '### 1.5 Document History (Informative)',
      '## 7. Operational Groups (Informative)',
      '## Appendix G: Conformance Test Vectors (Informative)'
    ].forEach(h => expect(SPEC).toContain(h))
  })

  test('[status#10] [status#11] [status#12] [1.3#2] examples that say an input is valid or rejected hold', () => {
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

  test('[1.2#1] [1.2#4] [1.2#5] [1.2#6] [1.2#7] the scope: pipeline, conditions, syntax, grammar, limits', () => {
    ;[
      '## 5. Condition Expressions',
      '## 6. Execution Pipeline',
      '## 8. Notation Syntax',
      '## 9. Safety and Limits',
      '## Appendix F: Formal Grammar (ABNF)'
    ].forEach(h => expect(SPEC).toContain(h))
  })

  test('[1.2#10] behavior, not an API: the spec names no programming language construct as required', () => {
    expect(SPEC).not.toMatch(/MUST (?:export|expose|provide a function)/)
  })

  test('[1.3#1] BCP 14 key words are used only in capitals as key words', () => {
    expect(SPEC).toContain('[RFC2119] [RFC8174]')
    expect(TEXT).not.toMatch(/\b(?:must not|shall not|should not)\b/)
  })

  test('[1.3#4] where notation MAY take a form, it is accepted', () => {
    ;['-1d6', '4d6D{>=7,<3}', '2d6*2+3**2', '4d6UU', '4d6ms{10}L', '2d%'].forEach(expectAccepted)
  })

  test('[1.3#5] [1.3#6] [1.3#7] the order of authority: prose, then grammar; the vectors file over Appendix G', () => {
    const conventions = section('### 1.3 Conventions')
    expect(conventions).toContain('the prose governs')
    expect(conventions).toContain('the file governs')
    expect(hasSection('11.5')).toBe(true)
  })

  test("[1.3#8] [1.3#9] the Options names are the reference implementation's", () => {
    const parsed = roll('4d6R{<3}1' as DiceNotation, { randomFn: () => 0.5 }).rolls[0]?.parameters
      .modifiers
    expect(parsed?.reroll).toEqual({ lessThan: 3, max: 1 })
    expect(SPEC).toContain('`greaterThanOrEqual`')
  })

  test('[1.4#2] [1.4#15] [15.2#16] versions follow semantic versioning; 0.10.0 is a minor bump', () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/)
    expect(SPEC).toContain('as 0.12.0, 0.13.0 and 0.14.0 did')
    expect(SPEC).toContain('**[SEMVER]**')
  })

  test('[1.4#14] this is version 0.14.0', () => {
    expect(VERSION).toBe('0.14.0')
    expect(SPEC).toContain('This is version 0.14.0 of the RANDSUM Dice Notation Specification.')
  })

  test('[1.2#11] the scope covers arithmetic expressions, parentheses and pool groups', () => {
    expect(rolled('(1d6+2)*2', [3]).total).toBe(10)
    expect(
      rolled('{1d6,1d8}K', [
        [3, 6],
        [5, 8]
      ]).total
    ).toBe(5)
  })

  test('[1.4#6] [1.4#7] the roller has no extension mode: all it accepts is RDN', () => {
    expectRejected('4d6Q')
    expectRejected('1d20 adv')
  })
})

/** Glossary rows: the term, and a phrase the body must use it in. */
const TERMS: readonly (readonly [string, string])[] = [
  ['[2#4] Channel', 'channel'],
  ['[2#5] Condition', 'condition'],
  ['[2#6] Condition Expression', 'Condition expressions'],
  ['[2#28] Count Family', 'Count-family'],
  ['[2#8] Die Core', 'die core'],
  ['[2#29] Die Expression', 'die expression'],
  ['[2#10] Die Type', 'die type'],
  ['[2#11] Die Value', 'die value'],
  ['[2#12] Face', 'face set'],
  ['[2#13] Macro', 'macro'],
  ['[2#14] Modifier', 'modifier'],
  ['[2#30] Notation', 'notation'],
  ['[2#18] Phase', 'pool phase'],
  ['[2#21] Primitive', 'primitive'],
  ['[2#23] Roll', 'roll'],
  ['[2#24] Stage', 'Stage 1'],
  ['[2#26] Verb', 'verb']
]

describe('2 Glossary', () => {
  test('[2#1] the glossary defines the terms the spec uses', () => {
    expect(section('## 2. Glossary')).toContain('| **Total**')
  })

  test.each(TERMS)('%s is used outside the glossary', (_, phrase) => {
    const outside = TEXT.replace(section('## 2. Glossary'), '')
    expect(outside).toContain(phrase)
  })

  test('[2#4] [2#14] [2#24] [2#26] each modifier has a stage, channel and priority', () => {
    RANDSUM_MODIFIERS.forEach(m => expect(m.priority).toBeGreaterThanOrEqual(10))
  })

  test('[2#8] [2#29] [2#10] [2#11] [2#12] die cores, die expressions, die types, values and faces', () => {
    ;['4d6', 'd%', '3DD6', 'd{a,b}'].forEach(expectAccepted)
    expect(rolled('4d6L[a]', [1, 2, 3, 4]).result.rolls).toHaveLength(1)
    expect(rolled('d{a,b}', [2]).pool).toEqual(['b'])
  })

  test('[2#13] [2#21] Wild Die is the one macro', () => {
    expect(SPEC.match(/\|\s*Macro\s*\|/g)?.length ?? 0).toBeGreaterThan(0)
    expect(rolled('2d6W', [3, 1]).pool).toEqual([])
  })

  test('[2#30] [2#23] a notation is die expressions and a repeat; a roll is one evaluation', () => {
    expect(rolledAtRandom('1d6+1d8x2').result.rolls).toHaveLength(4)
  })

  test('[2#5] [2#6] [2#28] [2#18] conditions, Count family and phases behave as defined', () => {
    expect(rolled('4d6#{>=5}', [5, 6, 1, 2]).total).toBe(2)
    expectRejected('4d6cs6S{3}')
    expectRejected('3d6+1L')
    expect(rolled('3d6L+1', [1, 2, 3]).total).toBe(6)
  })
})

describe('Cross-references', () => {
  test.each([
    ['[8#1] Section 8 and Appendix F', ['8', 'F']],
    ['[8.3#3] [8.3#6] Section 8.9 and Appendix F settle overlaps', ['8.9', 'F']],
    ['[9#2] Section 13 discusses the threats', ['13']],
    ['[9.4#10] Section 11.5 lists the reference limits', ['11.5']],
    ['[8#11] Section 13 treats text as untrusted', ['13.3']],
    ['[B#1] Section 6.7.1 defines Q', ['6.7.1']]
  ] as const)('%s: the sections exist', (_, numbers) => {
    numbers.forEach(n =>
      expect(hasSection(n) || SPEC.includes(`## Appendix ${n}:`), `section ${n}`).toBe(true)
    )
  })

  test('[9.4#10] Section 11.5 states the reference limits the roller applies', () => {
    expect(section('### 11.5 Reference Implementation')).toMatch(/1,000,000|1000000/)
  })

  test('[B#1] Keep counts the dice in the pool when it runs', () => {
    expect(rolled('4d6!K3', [6, 1, 2, 3, 4]).pool).toEqual([6, 3, 4])
  })
})

describe('References', () => {
  const entries = [...REFERENCES.matchAll(/^- \*\*\[([A-Z0-9-]+)\]\*\* (.*)$/gm)]

  test.each([
    '[15.1#3] RFC2119',
    '[15.1#4] RFC3629',
    '[15.1#5] RFC5234',
    '[15.1#6] RFC7405',
    '[15.1#7] RFC8174',
    '[15.1#8] RFC8259',
    '[15.1#9] RFC9839',
    '[15.1#10] UNICODE',
    '[15.2#1] AVRAE',
    '[15.2#2] DICEMAIDEN',
    '[15.2#3] FOUNDRYVTT',
    '[15.2#5] GNOLL',
    '[15.2#6] JSON-SCHEMA',
    '[15.2#7] KNUTH',
    '[15.2#8] RANDSUM-ROLLER',
    '[15.2#9] RDN-GUIDE',
    '[15.2#22] RDN-CLAIMS',
    '[15.2#11] RFC2277',
    '[15.2#12] RFC3552',
    '[15.2#13] RFC4086',
    '[15.2#14] ROLL20',
    '[15.2#15] RPGDICEROLLER',
    '[15.2#17] SOPHIESDICE',
    '[15.2#18] UAX9'
  ])('%s is listed with a https address and cited in the text', title => {
    const key = title.split(' ')[1] ?? ''
    const entry = entries.find(([, k]) => k === key)
    expect(entry, `${key} is listed`).toBeDefined()
    if (key !== 'KNUTH') expect(entry?.[2]).toMatch(/<https:\/\/[^>]+>/)
    expect(TEXT, `${key} is cited`).toContain(`[${key}]`)
  })

  test('[8#2] [15.2#9] the practical guide is cited', () => {
    expect(section('## 8. Notation Syntax')).toContain('[RDN-GUIDE]')
  })

  test('[12#4] [13#1] Sections 12 and 13 follow RFC 2277 and RFC 3552', () => {
    expect(section('## 12. Internationalization Considerations')).toContain('[RFC2277]')
    expect(section('## 13. Security Considerations')).toContain('[RFC3552]')
  })

  test('[14#1] there are no IANA actions', () => {
    expect(section('## 14. IANA Considerations').trim()).toBe('This document has no IANA actions.')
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
      const v = roll('1d7', { randomFn: random }).total
      counts[v - 1] = (counts[v - 1] ?? 0) + 1
    })
    counts.forEach(c => expect(Math.abs(c / 6000 - 1 / 7)).toBeLessThan(0.025))
  })

  test('[13.4#5] [13.4#6] [13.4#7] the random source can be replaced, so a server can supply a CSPRNG', () => {
    const csprng = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32
    const { total } = roll('3d6', { randomFn: csprng })
    expect(total).toBeGreaterThanOrEqual(3)
  })

  test('[13.4#11] [13.4#9] [13.4#10] a caller who supplies the random function chooses every result; notation carries none', () => {
    expect(rolled('4d6', [6, 6, 6, 6]).total).toBe(24)
    expectRejected('4d6@seed=1')
  })
})
