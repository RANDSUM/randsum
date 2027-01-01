/**
 * The faceted classification (Section 3), each modifier's classification,
 * Options, Aliases and Inherits lines (Section 6), and Appendices A, B and C,
 * checked against the roller: its priorities (RANDSUM_MODIFIERS), its verbs
 * (the docs' `category`), the options its parser produces, and how each
 * modifier behaves on a pool.
 */
import { describe, expect, test } from 'bun:test'
import { MODIFIER_DOCS } from '../../../src/docs'
import { RANDSUM_MODIFIERS } from '../support'
import type { ModifierOptions } from '../../../src'
import { validateNotation } from '../../../src/validate'
import { expectSameRoll, rolled } from '../support'
import { LEXICON } from '../../../src/core/lexicon.generated'
import { specText } from '../claims/registry'

type Stage = 1 | 2 | 3
type Channel = 'Pool' | 'Total'
type Status = 'Primitive' | 'Alias' | 'Macro'

interface Row {
  /** The claims this row checks. */
  readonly claims: string
  readonly name: string
  readonly status: Status
  readonly stage: Stage
  readonly verb: string
  readonly channel: Channel
  /** The roller modifier it runs as, and the docs key that carries its verb. */
  readonly runsAs: keyof ModifierOptions
  readonly docKey: string
  /** A notation for it, the options the parser gives, and a roll to check its channel on. */
  readonly notation: string
  readonly options: unknown
  readonly values: readonly number[]
  /** For an alias: the notation it de-aliases to. */
  readonly deAliased?: string
}

const ROWS: readonly Row[] = [
  {
    claims: '    [B#5] ',
    name: 'Cap',
    status: 'Primitive',
    stage: 1,
    verb: 'Clamp',
    channel: 'Pool',
    runsAs: 'cap',
    docKey: 'C{..}',
    notation: '4d6C{>5}',
    options: { cap: { greaterThan: 5 } },
    values: [6, 1, 5, 2]
  },
  {
    claims: '    [B#6] ',
    name: 'Replace',
    status: 'Primitive',
    stage: 1,
    verb: 'Map',
    channel: 'Pool',
    runsAs: 'replace',
    docKey: 'V{..}',
    notation: '4d6V{>4=6}',
    options: { replace: [{ from: { greaterThan: 4 }, to: 6 }] },
    values: [6, 1, 5, 2]
  },
  {
    claims: '   [B#7] ',
    name: 'Reroll',
    status: 'Primitive',
    stage: 2,
    verb: 'Substitute',
    channel: 'Pool',
    runsAs: 'reroll',
    docKey: 'R{..}',
    notation: '4d6R{<3}1',
    options: { reroll: { lessThan: 3, max: 1 } },
    values: [1, 3, 5, 4, 6]
  },
  {
    claims: '[8.5.1#7]   [8.5.2#2][B#8] ',
    name: 'Reroll Once',
    status: 'Alias',
    stage: 2,
    verb: 'Substitute',
    channel: 'Pool',
    runsAs: 'reroll',
    docKey: 'ro{..}',
    notation: '4d6ro{1}',
    options: { reroll: { exact: [1], once: true } },
    values: [1, 3, 5, 4, 1],
    deAliased: '4d6ro{1}'
  },
  {
    claims: '     ',
    name: 'Explode',
    status: 'Primitive',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    runsAs: 'explode',
    docKey: '!',
    notation: '4d6!{>4}',
    options: { explode: { greaterThan: 4 } },
    values: [6, 1, 3, 2, 2]
  },
  {
    claims: '    [B#17] ',
    name: 'Compound',
    status: 'Primitive',
    stage: 2,
    verb: 'Accumulate',
    channel: 'Pool',
    runsAs: 'compound',
    docKey: '!!',
    notation: '4d6!!2',
    options: { compound: 2 },
    values: [6, 1, 3, 2, 2]
  },
  {
    claims: '   [B#18]  ',
    name: 'Penetrate',
    status: 'Primitive',
    stage: 2,
    verb: 'Accumulate',
    channel: 'Pool',
    runsAs: 'penetrate',
    docKey: '!p',
    notation: '4d6!p{>5}',
    options: { penetrate: { greaterThan: 5 } },
    values: [6, 1, 3, 2, 2]
  },
  {
    claims: '  [8.7.6#7]  [B#19] ',
    name: 'Explode Sequence',
    status: 'Primitive',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    runsAs: 'explodeSequence',
    docKey: '!s{..}',
    notation: '4d6!s{4,8}',
    options: { explodeSequence: [4, 8] },
    values: [6, 1, 3, 2, 2]
  },
  {
    claims: '  [B#20] ',
    name: 'Inflation',
    status: 'Alias',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    runsAs: 'explodeSequence',
    docKey: '!i',
    notation: '4d6!i',
    options: { explodeSequence: [8, 10, 12, 20, 100] },
    values: [6, 1, 3, 2, 2],
    deAliased: '4d6!s{8,10,12,20,100}'
  },
  {
    claims: '  [B#21] ',
    name: 'Reduction',
    status: 'Alias',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    runsAs: 'explodeSequence',
    docKey: '!r',
    notation: '4d6!r',
    options: { explodeSequence: [4] },
    values: [6, 1, 3, 2, 2],
    deAliased: '4d6!s{4}'
  },
  {
    claims: '    [B#22]  ',
    name: 'Wild Die',
    status: 'Macro',
    stage: 2,
    verb: 'Dispatch',
    channel: 'Pool',
    runsAs: 'wildDie',
    docKey: 'W',
    notation: '4d6W',
    options: { wildDie: true },
    values: [6, 1, 3, 1]
  },
  {
    claims: '    [B#9] ',
    name: 'Unique',
    status: 'Primitive',
    stage: 2,
    verb: 'Substitute',
    channel: 'Pool',
    runsAs: 'unique',
    docKey: 'U',
    notation: '4d6U{1}',
    options: { unique: { notUnique: [1] } },
    values: [6, 1, 6, 2, 3]
  },
  {
    claims: '  [8.6.1#15]  [B#10] ',
    name: 'Drop',
    status: 'Primitive',
    stage: 2,
    verb: 'Filter',
    channel: 'Pool',
    runsAs: 'drop',
    docKey: 'L',
    notation: '4d6D{>5}L',
    options: { drop: { greaterThan: 5, lowest: 1 } },
    values: [6, 1, 3, 2]
  },
  {
    claims: '     [B#11]  ',
    name: 'Keep',
    status: 'Alias',
    stage: 2,
    verb: 'Filter',
    channel: 'Pool',
    runsAs: 'keep',
    docKey: 'K',
    notation: '4d6K3',
    options: { keep: { highest: 3 } },
    values: [6, 1, 3, 2],
    deAliased: '4d6L'
  },
  {
    claims: ' [B#12]',
    name: 'Keep lowest',
    status: 'Alias',
    stage: 2,
    verb: 'Filter',
    channel: 'Pool',
    runsAs: 'keep',
    docKey: 'KL',
    notation: '4d6kl3',
    options: { keep: { lowest: 3 } },
    values: [6, 1, 3, 2],
    deAliased: '4d6H'
  },
  {
    claims: '  [B#13] [8.1#15] ',
    name: 'Keep Middle',
    status: 'Alias',
    stage: 2,
    verb: 'Filter',
    channel: 'Pool',
    runsAs: 'drop',
    docKey: 'KM',
    notation: '4d6KM',
    options: { drop: { lowest: 1, highest: 1 } },
    values: [6, 1, 3, 2],
    deAliased: '4d6LH'
  },
  {
    claims: '  [8.8.1#15]  [B#23] ',
    name: 'Count',
    status: 'Primitive',
    stage: 3,
    verb: 'Reinterpret',
    channel: 'Total',
    runsAs: 'count',
    docKey: '#{..}',
    notation: '4d6#{>=5,<=1}',
    options: { count: { greaterThanOrEqual: 5, lessThanOrEqual: 1, deduct: true } },
    values: [6, 1, 3, 5]
  },
  {
    claims: '  [B#24] ',
    name: 'Count Successes',
    status: 'Alias',
    stage: 3,
    verb: 'Reinterpret',
    channel: 'Total',
    runsAs: 'count',
    docKey: 'S{..}',
    notation: '4d6S{5}',
    options: { count: { greaterThanOrEqual: 5 } },
    values: [6, 1, 3, 5],
    deAliased: '4d6#{>=5}'
  },
  {
    claims: '  [B#25] ',
    name: 'Count Failures',
    status: 'Alias',
    stage: 3,
    verb: 'Reinterpret',
    channel: 'Total',
    runsAs: 'count',
    docKey: 'F{..}',
    notation: '4d6F{2}',
    options: { count: { lessThanOrEqual: 2 } },
    values: [6, 1, 3, 5],
    deAliased: '4d6#{<=2}'
  },
  {
    claims: '    [B#15] ',
    name: 'Explode Once',
    status: 'Primitive',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    runsAs: 'explodeOnce',
    docKey: '!o',
    notation: '4d6!o',
    options: { explodeOnce: true },
    values: [6, 1, 3, 2, 6]
  },
  {
    claims: '    [B#14][B#16] ',
    name: 'Explode Limit',
    status: 'Primitive',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    runsAs: 'explodeLimit',
    docKey: '!N',
    notation: '4d6!2',
    options: { explodeLimit: { limit: 2 } },
    values: [6, 1, 3, 2, 6, 6]
  },
  {
    claims: '    [B#26] ',
    name: 'Subtract Failures',
    status: 'Primitive',
    stage: 3,
    verb: 'Reinterpret',
    channel: 'Total',
    runsAs: 'subtractFailures',
    docKey: 'sf{..}',
    notation: '4d6sf{<3}',
    options: { subtractFailures: { lessThan: 3 } },
    values: [6, 1, 3, 5]
  },
  {
    claims: '    [B#27] ',
    name: 'Deduct Failures',
    status: 'Primitive',
    stage: 3,
    verb: 'Reinterpret',
    channel: 'Total',
    runsAs: 'deductFailures',
    docKey: 'df{..}',
    notation: '4d6df{=1}',
    options: { deductFailures: { exact: [1] } },
    values: [6, 1, 3, 5]
  },
  {
    claims: '   [B#29] ',
    name: 'Margin Below',
    status: 'Primitive',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    runsAs: 'marginBelow',
    docKey: 'ms{<..}',
    notation: '4d6ms{<20}',
    options: { marginBelow: 20 },
    values: [6, 1, 3, 5]
  },
  {
    claims: '[5.3#14] ',
    name: 'Multiply',
    status: 'Primitive',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    runsAs: 'multiply',
    docKey: '*',
    notation: '4d6*2',
    options: { multiply: 2 },
    values: [6, 1, 3, 5]
  },
  {
    claims: '[5.3#10] ',
    name: 'Plus',
    status: 'Primitive',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    runsAs: 'plus',
    docKey: '+',
    notation: '4d6+2',
    options: { plus: 2 },
    values: [6, 1, 3, 5]
  },
  {
    claims: '      ',
    name: 'Minus',
    status: 'Alias',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    runsAs: 'minus',
    docKey: '-',
    notation: '4d6-2',
    options: { minus: 2 },
    values: [6, 1, 3, 5],
    deAliased: '4d6+3-2-3'
  },
  {
    claims: '   [B#28] ',
    name: 'Margin of Success',
    status: 'Alias',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    runsAs: 'minus',
    docKey: 'ms{..}',
    notation: '4d6ms{2}',
    options: { minus: 2 },
    values: [6, 1, 3, 5],
    deAliased: '4d6-2'
  },
  {
    claims: '     ',
    name: 'Integer Divide',
    status: 'Primitive',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    runsAs: 'integerDivide',
    docKey: '//',
    notation: '4d6//2',
    options: { integerDivide: 2 },
    values: [6, 1, 3, 5]
  },
  {
    claims: '     ',
    name: 'Modulo',
    status: 'Primitive',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    runsAs: 'modulo',
    docKey: '%',
    notation: '4d6%4',
    options: { modulo: 4 },
    values: [6, 1, 3, 5]
  }
]

/** Arithmetic is no modifier of a die expression, so Appendix B has no row for it. */
const ARITHMETIC = new Set(['Multiply', 'Plus', 'Minus', 'Integer Divide', 'Modulo'])

const SPEC = specText('v1.0.0')
const APPENDIX_B = SPEC.slice(SPEC.indexOf('## Appendix B'), SPEC.indexOf('## Appendix C'))

/** Appendix B's row for a modifier: its notation, status, stage, verb, de-aliasing and section. */
function appendixRow(name: string): string[] | undefined {
  const line = APPENDIX_B.split('\n').find(l => l.startsWith(`| ${name} `))
  return line
    ?.split('|')
    .slice(1, -1)
    .map(cell => cell.trim())
}
const VERBS = [
  'Clamp',
  'Map',
  'Filter',
  'Substitute',
  'Generate',
  'Accumulate',
  'Scale',
  'Reinterpret'
]

function sectionOf(name: string): string | undefined {
  return RANDSUM_MODIFIERS.find(m => m.name === name)?.section
}

const sum = (pool: readonly (number | string)[]): number =>
  pool.reduce<number>((s, v) => s + Number(v), 0)

describe('Each modifier: classification line, Options, Aliases, Appendices A, B and C', () => {
  test.each(ROWS.map(r => [`${r.claims} ${r.name}`, r] as const))('%s', (_, row) => {
    // Appendix B's row: status, stage, verb and section, as the lexicon gives them.
    const cells = appendixRow(row.name)
    if (ARITHMETIC.has(row.name)) {
      expect(cells).toBeUndefined()
      expect(SPEC).toContain(`**${row.name}**`)
    } else {
      if (cells === undefined) throw new Error(`Appendix B has no row for ${row.name}`)
      const [, , status, stage, verb, , section] = cells
      expect([status, Number(stage), verb]).toEqual([
        row.status,
        row.stage,
        row.status === 'Macro' ? '(Accumulate or Filter)' : row.verb
      ])
      expect(LEXICON.features.find(f => f.name === row.name)?.section).toBe(section)
    }
    // Verb, as the roller's docs classify it.
    expect(String(MODIFIER_DOCS[row.docKey]?.category)).toBe(row.verb)
    // Options: what the parser produces for the notation.
    const parsed = validateNotation(row.notation)
    if (!parsed.valid) throw new Error(parsed.error.message)
    expect(parsed.options[0]?.modifiers).toEqual(row.options as ModifierOptions)
    // Channel: a Pool modifier leaves the total as the pool's sum; a Total modifier leaves the pool alone.
    const { pool, total } = rolled(row.notation, row.values)
    if (row.channel === 'Pool') {
      expect(total).toBe(sum(pool))
    } else {
      expect(pool).toEqual(rolled('4d6', row.values).pool)
    }
    // An alias rolls as what it de-aliases to.
    if (row.deAliased !== undefined) expectSameRoll(row.notation, row.deAliased, row.values)
  })
})

describe('3 Classification system', () => {
  test('    every modifier has a status, stage, verb and channel', () => {
    const names = new Set(ROWS.map(r => r.runsAs))
    RANDSUM_MODIFIERS.filter(m => m.name !== 'sort').forEach(m =>
      expect(names.has(m.name)).toBe(true)
    )
    ROWS.forEach(r => {
      expect(['Primitive', 'Alias', 'Macro']).toContain(r.status)
      expect(['Pool', 'Total']).toContain(r.channel)
    })
  })

  test('   the facets combine as Section 3.6 constrains: channel follows stage', () => {
    ROWS.forEach(r => expect(r.channel).toBe(r.stage === 3 ? 'Total' : 'Pool'))
  })

  test(' a primitive has a behavior of its own in the roller', () => {
    ROWS.filter(r => r.status === 'Primitive').forEach(r => {
      expect(RANDSUM_MODIFIERS.some(m => m.name === r.runsAs)).toBe(true)
    })
  })

  test('   [B#3] the macro Wild Die acts as Accumulate, Filter or nothing by the value rolled', () => {
    expect(rolled('3d6W', [3, 4, 6, 2]).pool).toEqual([3, 4, 8])
    expect(rolled('3d6W', [3, 4, 1]).pool).toEqual([3])
    expect(rolled('3d6W', [3, 4, 2]).pool).toEqual([3, 4, 2])
    expect(VERBS.includes(String(MODIFIER_DOCS['W']?.category))).toBe(false)
  })

  test(' the derivation statuses are exactly primitive, alias and macro', () => {
    expect(new Set(ROWS.map(r => r.status))).toEqual(new Set(['Primitive', 'Alias', 'Macro']))
  })

  test(' there are exactly eight verbs, and every modifier but the macro has one', () => {
    const used = new Set(ROWS.filter(r => r.status !== 'Macro').map(r => r.verb))
    expect([...used].sort()).toEqual([...VERBS].sort())
  })

  test.each([
    [' Clamp: values bounded, size unchanged', '4d6C{>4}', 4],
    [' Map: values substituted, size unchanged', '4d6V{1=6}', 4],
    [' Filter: dice removed', '4d6L', 3],
    [' Substitute: matching dice rerolled, size unchanged', '4d6R{1}', 4],
    [' Generate: new dice appended', '4d6!', 5],
    [' Accumulate: rolls folded into a die, size unchanged', '4d6!!', 4]
  ] as const)('%s', (_, notation, size) => {
    expect(rolled(notation, [6, 1, 3, 2, 4, 5]).pool).toHaveLength(size)
  })

  test(' Scale transforms the total arithmetically', () => {
    expect(rolled('2d6*3', [2, 4]).total).toBe(18)
  })

  test(' Reinterpret replaces the sum with a count', () => {
    expect(rolled('3d6#{>0}', [6, 6, 6]).total).toBe(3)
  })

  test(' Sort reorders the pool in the total phase and changes no value', () => {
    expect(sectionOf('sort')).toBe('8.10')
    expect(rolled('3d6sa', [3, 1, 2]).pool).toEqual([1, 2, 3])
  })

  test('[8.1#15] an alias runs where it is written: Keep before Explode runs first', () => {
    expect(rolled('4d6K3!', [1, 6, 3, 4, 2]).pool).toEqual([6, 3, 4, 2])
    expect(rolled('4d6!K3', [1, 6, 3, 4, 2]).pool).toEqual([6, 3, 4])
  })

  test('[B#30] Sort is a presentation directive: no Appendix B row, no verb, and no total changed', () => {
    expect(appendixRow('Sort')).toBeUndefined()
    expect(VERBS.includes(String(MODIFIER_DOCS['sort']?.category))).toBe(false)
    expect(rolled('3d6sd', [3, 1, 2]).total).toBe(6)
  })

  test('    [1.4#6]  [1.2#10] Appendix B and the arithmetic name every modifier the roller registers', () => {
    const registered = RANDSUM_MODIFIERS.map(m => m.name).sort()
    const listed = [...new Set([...ROWS.map(r => r.runsAs), 'sort'])].sort()
    expect(listed).toEqual(registered)
  })

  test('  the Stage 2 and Stage 3 contracts hold for every modifier of those stages', () => {
    ROWS.filter(r => r.stage === 3).forEach(r => {
      expect(rolled(r.notation, r.values).pool).toEqual(rolled('4d6', r.values).pool)
    })
  })

  test('  annotations and repeats are no modifiers and carry no priority', () => {
    const names = RANDSUM_MODIFIERS.map(m => m.name as string)
    expect(names).not.toContain('label')
    expect(names).not.toContain('repeat')
  })

  test.each([
    [' standard', '3d6', undefined],
    [' [6.2#11] custom faces', 'd{a,b}', 'custom'],
    [' draw', '3DD6', 'draw']
  ] as const)('%s is a primitive die type of its own', (_, notation, dieType) => {
    const parsed = validateNotation(notation)
    if (!parsed.valid) throw new Error(parsed.error.message)
    expect(parsed.options[0]?.dieType).toBe(dieType)
  })
})
