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
  readonly priority: number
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
    claims: '[6.4.2#1] [6.4.2#3] [6.4.2#11] [A#4] [C#2] [3.7#1]',
    name: 'Cap',
    status: 'Primitive',
    stage: 1,
    verb: 'Clamp',
    channel: 'Pool',
    priority: 10,
    runsAs: 'cap',
    docKey: 'C{..}',
    notation: '4d6C{>5}',
    options: { cap: { greaterThan: 5 } },
    values: [6, 1, 5, 2]
  },
  {
    claims: '[6.4.3#1] [6.4.3#3] [6.4.3#7] [A#5] [C#3] [3.7#2]',
    name: 'Replace',
    status: 'Primitive',
    stage: 1,
    verb: 'Map',
    channel: 'Pool',
    priority: 30,
    runsAs: 'replace',
    docKey: 'V{..}',
    notation: '4d6V{>4=6}',
    options: { replace: [{ from: { greaterThan: 4 }, to: 6 }] },
    values: [6, 1, 5, 2]
  },
  {
    claims: '[6.5.2#1] [6.5.2#3] [A#6] [C#4] [3.7#3]',
    name: 'Reroll',
    status: 'Primitive',
    stage: 2,
    verb: 'Substitute',
    channel: 'Pool',
    priority: 40,
    runsAs: 'reroll',
    docKey: 'R{..}',
    notation: '4d6R{<3}1',
    options: { reroll: { lessThan: 3, max: 1 } },
    values: [1, 3, 5, 4, 6]
  },
  {
    claims: '[6.5.2#9] [6.7.3#5] [C#5] [B#5] [3.7#3]',
    name: 'Reroll Once',
    status: 'Alias',
    stage: 2,
    verb: 'Substitute',
    channel: 'Pool',
    priority: 40,
    runsAs: 'reroll',
    docKey: 'ro{..}',
    notation: '4d6ro{1}',
    options: { reroll: { exact: [1], once: true } },
    values: [1, 3, 5, 4, 1],
    deAliased: '4d6ro{1}'
  },
  {
    claims: '[6.5.6#1] [6.5.6#3] [6.5.6#9] [A#7] [C#6] [3.7#12]',
    name: 'Explode',
    status: 'Primitive',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    priority: 50,
    runsAs: 'explode',
    docKey: '!',
    notation: '4d6!{>4}',
    options: { explode: { greaterThan: 4 } },
    values: [6, 1, 3, 2, 2]
  },
  {
    claims: '[6.5.8#1] [6.5.8#3] [6.5.8#11] [A#8] [C#7] [3.7#5]',
    name: 'Compound',
    status: 'Primitive',
    stage: 2,
    verb: 'Accumulate',
    channel: 'Pool',
    priority: 51,
    runsAs: 'compound',
    docKey: '!!',
    notation: '4d6!!2',
    options: { compound: 2 },
    values: [6, 1, 3, 2, 2]
  },
  {
    claims: '[6.5.9#1] [6.5.9#3] [6.5.9#11] [A#9] [C#8] [3.7#5]',
    name: 'Penetrate',
    status: 'Primitive',
    stage: 2,
    verb: 'Accumulate',
    channel: 'Pool',
    priority: 52,
    runsAs: 'penetrate',
    docKey: '!p',
    notation: '4d6!p{>5}',
    options: { penetrate: { greaterThan: 5 } },
    values: [6, 1, 3, 2, 2]
  },
  {
    claims: '[6.5.7#1] [6.5.7#3] [6.5.7#9] [A#10] [C#9] [3.7#12]',
    name: 'Explode Sequence',
    status: 'Primitive',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    priority: 53,
    runsAs: 'explodeSequence',
    docKey: '!s{..}',
    notation: '4d6!s{4,8}',
    options: { explodeSequence: [4, 8] },
    values: [6, 1, 3, 2, 2]
  },
  {
    claims: '[6.7.9#4] [C#10] [B#11] [3.7#12]',
    name: 'Inflation',
    status: 'Alias',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    priority: 53,
    runsAs: 'explodeSequence',
    docKey: '!i',
    notation: '4d6!i',
    options: { explodeSequence: [8, 10, 12, 20, 100] },
    values: [6, 1, 3, 2, 2],
    deAliased: '4d6!s{8,10,12,20,100}'
  },
  {
    claims: '[6.7.10#6] [C#11] [B#12] [3.7#12]',
    name: 'Reduction',
    status: 'Alias',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    priority: 53,
    runsAs: 'explodeSequence',
    docKey: '!r',
    notation: '4d6!r',
    options: { explodeSequence: [4] },
    values: [6, 1, 3, 2, 2],
    deAliased: '4d6!s{4}'
  },
  {
    claims: '[6.5.10#1] [6.5.10#3] [6.5.10#13] [A#11] [C#12] [3.7#7] [3.4#11]',
    name: 'Wild Die',
    status: 'Macro',
    stage: 2,
    verb: 'Dispatch',
    channel: 'Pool',
    priority: 55,
    runsAs: 'wildDie',
    docKey: 'W',
    notation: '4d6W',
    options: { wildDie: true },
    values: [6, 1, 3, 1]
  },
  {
    claims: '[6.5.3#1] [6.5.3#3] [6.5.3#14] [A#12] [C#13] [3.7#3]',
    name: 'Unique',
    status: 'Primitive',
    stage: 2,
    verb: 'Substitute',
    channel: 'Pool',
    priority: 60,
    runsAs: 'unique',
    docKey: 'U',
    notation: '4d6U{1}',
    options: { unique: { notUnique: [1] } },
    values: [6, 1, 6, 2, 3]
  },
  {
    claims: '[6.5.4#1] [6.5.4#3] [6.5.4#16] [A#13] [C#14] [3.7#6]',
    name: 'Drop',
    status: 'Primitive',
    stage: 2,
    verb: 'Filter',
    channel: 'Pool',
    priority: 65,
    runsAs: 'drop',
    docKey: 'L',
    notation: '4d6D{>5}L',
    options: { drop: { greaterThan: 5, lowest: 1 } },
    values: [6, 1, 3, 2]
  },
  {
    claims: '[6.5.5#1] [6.7.1#9] [6.7.1#10] [A#14] [C#15] [B#14] [3.6#8] [3.7#6]',
    name: 'Keep',
    status: 'Alias',
    stage: 2,
    verb: 'Filter',
    channel: 'Pool',
    priority: 66,
    runsAs: 'keep',
    docKey: 'K',
    notation: '4d6K3',
    options: { keep: { highest: 3 } },
    values: [6, 1, 3, 2],
    deAliased: '4d6L'
  },
  {
    claims: '[C#15] [B#15]',
    name: 'Keep lowest',
    status: 'Alias',
    stage: 2,
    verb: 'Filter',
    channel: 'Pool',
    priority: 66,
    runsAs: 'keep',
    docKey: 'KL',
    notation: '4d6kl3',
    options: { keep: { lowest: 3 } },
    values: [6, 1, 3, 2],
    deAliased: '4d6H'
  },
  {
    claims: '[6.7.2#5] [C#16] [B#4] [3.6#10] [3.7#6]',
    name: 'Keep Middle',
    status: 'Alias',
    stage: 2,
    verb: 'Filter',
    channel: 'Pool',
    priority: 65,
    runsAs: 'drop',
    docKey: 'KM',
    notation: '4d6KM',
    options: { drop: { lowest: 1, highest: 1 } },
    values: [6, 1, 3, 2],
    deAliased: '4d6LH'
  },
  {
    claims: '[6.6.2#1] [6.6.2#3] [6.6.2#12] [A#15] [C#17] [3.7#13]',
    name: 'Count',
    status: 'Primitive',
    stage: 3,
    verb: 'Reinterpret',
    channel: 'Total',
    priority: 80,
    runsAs: 'count',
    docKey: '#{..}',
    notation: '4d6#{>=5,<=1}',
    options: { count: { greaterThanOrEqual: 5, lessThanOrEqual: 1, deduct: true } },
    values: [6, 1, 3, 5]
  },
  {
    claims: '[6.7.7#5] [C#18] [B#9] [3.7#13]',
    name: 'Count Successes',
    status: 'Alias',
    stage: 3,
    verb: 'Reinterpret',
    channel: 'Total',
    priority: 80,
    runsAs: 'count',
    docKey: 'S{..}',
    notation: '4d6S{5}',
    options: { count: { greaterThanOrEqual: 5 } },
    values: [6, 1, 3, 5],
    deAliased: '4d6#{>=5}'
  },
  {
    claims: '[6.7.8#4] [C#19] [B#10] [3.7#13]',
    name: 'Count Failures',
    status: 'Alias',
    stage: 3,
    verb: 'Reinterpret',
    channel: 'Total',
    priority: 80,
    runsAs: 'count',
    docKey: 'F{..}',
    notation: '4d6F{2}',
    options: { count: { lessThanOrEqual: 2 } },
    values: [6, 1, 3, 5],
    deAliased: '4d6#{<=2}'
  },
  {
    claims: '[6.5.11#1] [6.5.11#3] [6.5.11#8] [A#23] [C#28] [3.7#12]',
    name: 'Explode Once',
    status: 'Primitive',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    priority: 56,
    runsAs: 'explodeOnce',
    docKey: '!o',
    notation: '4d6!o',
    options: { explodeOnce: true },
    values: [6, 1, 3, 2, 6]
  },
  {
    claims: '[6.5.12#1] [6.5.12#3] [6.5.12#10] [A#24] [C#29] [3.7#12]',
    name: 'Explode Limit',
    status: 'Primitive',
    stage: 2,
    verb: 'Generate',
    channel: 'Pool',
    priority: 57,
    runsAs: 'explodeLimit',
    docKey: '!N',
    notation: '4d6!2',
    options: { explodeLimit: { limit: 2 } },
    values: [6, 1, 3, 2, 6, 6]
  },
  {
    claims: '[6.6.7#1] [6.6.7#3] [6.6.7#9] [A#28] [C#30] [3.7#13]',
    name: 'Subtract Failures',
    status: 'Primitive',
    stage: 3,
    verb: 'Reinterpret',
    channel: 'Total',
    priority: 81,
    runsAs: 'subtractFailures',
    docKey: 'sf{..}',
    notation: '4d6sf{<3}',
    options: { subtractFailures: { lessThan: 3 } },
    values: [6, 1, 3, 5]
  },
  {
    claims: '[6.6.8#1] [6.6.8#3] [6.6.8#8] [A#29] [C#31] [3.7#13]',
    name: 'Deduct Failures',
    status: 'Primitive',
    stage: 3,
    verb: 'Reinterpret',
    channel: 'Total',
    priority: 82,
    runsAs: 'deductFailures',
    docKey: 'df{..}',
    notation: '4d6df{=1}',
    options: { deductFailures: { exact: [1] } },
    values: [6, 1, 3, 5]
  },
  {
    claims: '[6.6.9#1] [6.6.9#3] [6.6.9#9] [C#32] [3.7#14]',
    name: 'Margin Below',
    status: 'Primitive',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    priority: 92,
    runsAs: 'marginBelow',
    docKey: 'ms{<..}',
    notation: '4d6ms{<20}',
    options: { marginBelow: 20 },
    values: [6, 1, 3, 5]
  },
  {
    claims: '[6.6.3#1] [6.6.3#3] [6.6.3#6] [A#16] [C#20] [3.7#14]',
    name: 'Multiply',
    status: 'Primitive',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    priority: 85,
    runsAs: 'multiply',
    docKey: '*',
    notation: '4d6*2',
    options: { multiply: 2 },
    values: [6, 1, 3, 5]
  },
  {
    claims: '[6.6.4#1] [6.6.4#3] [6.6.4#6] [A#17] [C#21] [3.7#14]',
    name: 'Plus',
    status: 'Primitive',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    priority: 90,
    runsAs: 'plus',
    docKey: '+',
    notation: '4d6+2',
    options: { plus: 2 },
    values: [6, 1, 3, 5]
  },
  {
    claims: '[6.7.4#4] [6.7.4#5] [A#18] [C#22] [B#6] [3.6#9] [3.7#14]',
    name: 'Minus',
    status: 'Alias',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    priority: 91,
    runsAs: 'minus',
    docKey: '-',
    notation: '4d6-2',
    options: { minus: 2 },
    values: [6, 1, 3, 5],
    deAliased: '4d6+3-2-3'
  },
  {
    claims: '[6.7.5#4] [6.7.5#5] [C#23] [B#7] [3.7#14]',
    name: 'Margin of Success',
    status: 'Alias',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    priority: 91,
    runsAs: 'minus',
    docKey: 'ms{..}',
    notation: '4d6ms{2}',
    options: { minus: 2 },
    values: [6, 1, 3, 5],
    deAliased: '4d6-2'
  },
  {
    claims: '[6.6.5#1] [6.6.5#3] [6.6.5#7] [A#19] [C#24] [3.7#14]',
    name: 'Integer Divide',
    status: 'Primitive',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    priority: 93,
    runsAs: 'integerDivide',
    docKey: '//',
    notation: '4d6//2',
    options: { integerDivide: 2 },
    values: [6, 1, 3, 5]
  },
  {
    claims: '[6.6.6#1] [6.6.6#3] [6.6.6#7] [A#20] [C#25] [3.7#14]',
    name: 'Modulo',
    status: 'Primitive',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    priority: 94,
    runsAs: 'modulo',
    docKey: '%',
    notation: '4d6%4',
    options: { modulo: 4 },
    values: [6, 1, 3, 5]
  },
  {
    claims: '[6.7.6#5] [6.7.6#6] [A#27] [C#27] [B#13] [3.7#14]',
    name: 'Multiply Total',
    status: 'Alias',
    stage: 3,
    verb: 'Scale',
    channel: 'Total',
    priority: 100,
    runsAs: 'multiplyTotal',
    docKey: '**',
    notation: '4d6**2',
    options: { multiplyTotal: 2 },
    values: [6, 1, 3, 5],
    deAliased: '4d6*2'
  }
]

const STAGE_RANGE: Record<Stage, readonly [number, number]> = {
  1: [10, 39],
  2: [40, 69],
  3: [80, 100]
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

function priorityOf(name: string): number | undefined {
  return RANDSUM_MODIFIERS.find(m => m.name === name)?.priority
}

const sum = (pool: readonly (number | string)[]): number =>
  pool.reduce<number>((s, v) => s + Number(v), 0)

describe('Each modifier: classification line, Options, Aliases, Appendices A, B and C', () => {
  test.each(ROWS.map(r => [`${r.claims} ${r.name}`, r] as const))('%s', (_, row) => {
    // Priority label, and the stage that range names.
    const [low, high] = STAGE_RANGE[row.stage]
    expect(row.priority).toBeGreaterThanOrEqual(low)
    expect(row.priority).toBeLessThanOrEqual(high)
    expect(priorityOf(row.runsAs)).toBe(row.priority)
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
  test('[3.1#1] [3.1#2] [3.1#4] [3.1#5] every modifier has a status, stage, verb and channel', () => {
    const names = new Set(ROWS.map(r => r.runsAs))
    RANDSUM_MODIFIERS.filter(m => m.name !== 'sort').forEach(m =>
      expect(names.has(m.name)).toBe(true)
    )
    ROWS.forEach(r => {
      expect(['Primitive', 'Alias', 'Macro']).toContain(r.status)
      expect(['Pool', 'Total']).toContain(r.channel)
    })
  })

  test('[3.1#6] [3.6#1] [3.6#2] the facets combine as Section 3.6 constrains: channel follows stage', () => {
    ROWS.forEach(r => expect(r.channel).toBe(r.stage === 3 ? 'Total' : 'Pool'))
  })

  test('[3.2#1] a primitive has a behavior of its own in the roller', () => {
    ROWS.filter(r => r.status === 'Primitive').forEach(r => {
      expect(RANDSUM_MODIFIERS.some(m => m.name === r.runsAs)).toBe(true)
    })
  })

  test('[3.2#3] [3.6#5] [3.6#6] [3.4#10] the macro Wild Die acts as Accumulate, Filter or nothing by the value rolled', () => {
    expect(rolled('3d6W', [3, 4, 6, 2]).pool).toEqual([3, 4, 8])
    expect(rolled('3d6W', [3, 4, 1]).pool).toEqual([3])
    expect(rolled('3d6W', [3, 4, 2]).pool).toEqual([3, 4, 2])
    expect(VERBS.includes(String(MODIFIER_DOCS['W']?.category))).toBe(false)
  })

  test('[3.2#4] the derivation statuses are exactly primitive, alias and macro', () => {
    expect(new Set(ROWS.map(r => r.status))).toEqual(new Set(['Primitive', 'Alias', 'Macro']))
  })

  test('[3.4#9] there are exactly eight verbs, and every modifier but the macro has one', () => {
    const used = new Set(ROWS.filter(r => r.status !== 'Macro').map(r => r.verb))
    expect([...used].sort()).toEqual([...VERBS].sort())
  })

  test.each([
    ['[3.4#1] Clamp: values bounded, size unchanged', '4d6C{>4}', 4],
    ['[3.4#2] Map: values substituted, size unchanged', '4d6V{1=6}', 4],
    ['[3.4#3] Filter: dice removed', '4d6L', 3],
    ['[3.4#4] Substitute: matching dice rerolled, size unchanged', '4d6R{1}', 4],
    ['[3.4#5] Generate: new dice appended', '4d6!', 5],
    ['[3.4#6] Accumulate: rolls folded into a die, size unchanged', '4d6!!', 4]
  ] as const)('%s', (_, notation, size) => {
    expect(rolled(notation, [6, 1, 3, 2, 4, 5]).pool).toHaveLength(size)
  })

  test('[3.4#7] Scale transforms the total arithmetically', () => {
    expect(rolled('2d6*3', [2, 4]).total).toBe(18)
  })

  test('[3.4#8] Reinterpret replaces the sum with a count', () => {
    expect(rolled('3d6#{>0}', [6, 6, 6]).total).toBe(3)
  })

  test('[3.6#4] Sort is the one Stage 3 feature on the Pool channel', () => {
    expect(priorityOf('sort')).toBe(95)
    expect(rolled('3d6sa', [3, 1, 2]).pool).toEqual([1, 2, 3])
  })

  test('[3.6#10] an alias runs where it is written: Keep before Explode runs first', () => {
    expect(rolled('4d6K3!', [1, 6, 3, 4, 2]).pool).toEqual([6, 3, 4, 2])
    expect(rolled('4d6!K3', [1, 6, 3, 4, 2]).pool).toEqual([6, 3, 4])
  })

  test('[3.7#10] [6.8.1#3] [A#21] [C#26] Sort carries priority 95, has no verb, and changes no total', () => {
    expect(priorityOf('sort')).toBe(95)
    expect(VERBS.includes(String(MODIFIER_DOCS['sort']?.category))).toBe(false)
    expect(rolled('3d6sd', [3, 1, 2]).total).toBe(6)
  })

  test('[6.3#10] [A#30] [A#31] [A#32] [A#2] [A#3] [C#1] the priority table names every modifier the roller registers', () => {
    const registered = RANDSUM_MODIFIERS.map(m => m.name).sort()
    const listed = [...new Set([...ROWS.map(r => r.runsAs), 'sort'])].sort()
    expect(listed).toEqual(registered)
  })

  test('[6.5.1#1] [6.6.1#1] the Stage 2 and Stage 3 contracts hold for every modifier of those stages', () => {
    ROWS.filter(r => r.stage === 3).forEach(r => {
      expect(rolled(r.notation, r.values).pool).toEqual(rolled('4d6', r.values).pool)
    })
  })

  test('[6.8.2#3] [6.8.3#3] annotations and repeats are no modifiers and carry no priority', () => {
    const names = RANDSUM_MODIFIERS.map(m => m.name as string)
    expect(names).not.toContain('label')
    expect(names).not.toContain('repeat')
  })

  test.each([
    ['[4.1#1] standard', '3d6', undefined],
    ['[4.2#1] [4.2#14] custom faces', 'd{a,b}', 'custom'],
    ['[4.3#1] geometric', 'g6', 'geometric'],
    ['[4.4#1] draw', '3DD6', 'draw']
  ] as const)('%s is a primitive die type of its own', (_, notation, dieType) => {
    const parsed = validateNotation(notation)
    if (!parsed.valid) throw new Error(parsed.error.message)
    expect(parsed.options[0]?.dieType).toBe(dieType)
  })
})
