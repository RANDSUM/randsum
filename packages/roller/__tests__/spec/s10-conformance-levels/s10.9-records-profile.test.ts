/**
 * Tests for the Records profile (spec Sections 10.9 and 10.9.1) and the vector
 * fields that carry it (11.3), through roller's conformance adapter: the record
 * each roll gives, read as the JSON the spec defines. Each title cites the claim
 * ids it checks; ../coverage.test.ts reads the citations.
 */
import { describe, expect, test } from 'bun:test'
import type {
  AdapterResponse,
  ConformanceFile,
  RecordNode,
  RecordStep,
  RollRecordJson
} from '@randsum/notation-spec'
import { judge, recordDifference, requestFor, runConformance } from '@randsum/notation-spec'
import file from '@randsum/notation-spec/vectors/v1.0.0.json'
import { evaluate } from '../adapter/evaluate'
import { specText } from '../claims/registry'

const FILE = file as ConformanceFile
const SPEC = specText('v1.0.0', 'conformance')

/**
 * The record of `notation` with its dice showing `rolls`, in the order drawn, as
 * the Records profile defines it: each step's description, which the
 * Descriptions profile adds (Section 10.9.2), is left out.
 */
function recordOf(notation: string, rolls: readonly number[]): RollRecordJson {
  const response: AdapterResponse = evaluate({ id: 1, notation, seedRolls: rolls })
  if (response.record === undefined) throw new Error(`no record for ${notation}`)
  return JSON.parse(JSON.stringify(response.record), (key, value: unknown) =>
    key === 'description' ? undefined : value
  )
}

const stepsOf = (record: RollRecordJson, pool = 0): readonly RecordStep[] =>
  record.pools[pool]?.steps ?? []

const modifiers = (record: RollRecordJson, pool = 0): readonly (string | undefined)[] =>
  stepsOf(record, pool).map(s => s.modifier)

describe('10.9 Conformance profiles', () => {
  test('[C3#1] [C3#2] [C3#3] a profile adds a capability, no notation, and this version defines three, Records, Descriptions and Seeded', () => {
    expect(SPEC).toContain('## C3. Profiles')
    expect(SPEC).toContain('### C3.1 Records')
    expect(SPEC).toContain('### C3.2 Descriptions')
    expect(SPEC).toContain('### C3.3 Seeded')
    // The same notation is valid with the profile or without it
    const plain = evaluate({ id: 1, notation: '4d6L', seedRolls: [1, 2, 3, 4] })
    expect(plain.pool).toEqual([2, 3, 4])
    expect(plain.record).toBeDefined()
  })

  test('[C2#7] [C3#4] [C3#5] [C3#7] [C3#8] a claim names the profile after a level it holds at', async () => {
    expect(SPEC).toContain(
      'RDN 1.0.0 Level 2 (VTT Baseline) conformant, with Records and Descriptions'
    )
    const report = await runConformance(FILE, evaluate, { records: true })
    expect(report.highestLevel).toBe(4)
    expect(report.records?.passed).toBe(true)
    expect(report.records?.level).toBe(4)
    // One wrong record at Level 2 holds the profile to Level 1
    const level2 = FILE.vectors.find(v => v.conformanceLevel === 2 && v.expectedRecord)
    const broken = await runConformance(
      FILE,
      request => {
        const response = evaluate(request)
        if (request.id !== level2?.id) return response
        const { record: _, ...rest } = response
        return rest
      },
      { records: true }
    )
    expect(broken.highestLevel).toBe(4)
    expect(broken.records?.level).toBe(1)
  })
})

describe('10.9.1 Records', () => {
  test('[C3.1#1] [C3.1#2] [C3.1#3] [C3.1#4] [C3.1#5] [C3.1#6] a record is the expression and one entry of steps per die expression', () => {
    const record = recordOf('floor((1d20+2d6)/2)', [12, 3, 4])
    expect(Object.keys(record)).toEqual(['expression', 'pools'])
    expect(record.pools).toHaveLength(2)
    record.pools.forEach(entry => expect(Object.keys(entry)).toEqual(['steps']))
    expect(record.expression.kind).toBe('function')
    // Die expressions inside parentheses and pool groups have entries too
    expect(recordOf('(1d8+4)*2', [5]).pools).toHaveLength(1)
    expect(recordOf('{1d6,1d8}K', [2, 7]).pools).toHaveLength(2)
  })

  test('[C3.1#7] [C3.1#8] [C3.1#10] [C3.1#11] [C3.1#15] a step has its modifier, pool and origins; the first has no modifier', () => {
    const record = recordOf('4d6R{<3}L', [1, 5, 4, 4, 4])
    const [first, ...rest] = stepsOf(record)
    expect(first).toEqual({ pool: [1, 5, 4, 4], origins: [null, null, null, null] })
    expect(rest.map(s => s.modifier)).toEqual(['Reroll', 'Drop'])
    rest.forEach(s => expect(s.origins).toHaveLength(s.pool.length))
  })

  test('[C3.1#9] an alternative spelling is named as the RDN form it stands for', () => {
    expect(modifiers(recordOf('1d20r<3', [2, 15]))).toEqual([undefined, 'Reroll Once'])
    expect(modifiers(recordOf('5d10cs>=8', [8, 2, 9, 1, 3]))).toEqual([undefined, 'Count'])
    expect(modifiers(recordOf('2d20kh1', [4, 17]))).toEqual([undefined, 'Keep'])
  })

  test('[C3.1#12] [C3.1#19] [C3.1#20] a die keeps its origin when changed in place; an added die has none', () => {
    expect(stepsOf(recordOf('4d6C{>5}', [6, 2, 6, 3]))[1]?.origins).toEqual([0, 1, 2, 3])
    expect(stepsOf(recordOf('4d6V{1=6}', [1, 2, 1, 3]))[1]?.origins).toEqual([0, 1, 2, 3])
    expect(stepsOf(recordOf('2d6!!', [6, 3, 2]))[1]).toEqual({
      modifier: 'Compound',
      pool: [8, 3],
      origins: [0, 1]
    })
    expect(stepsOf(recordOf('3d6!', [6, 2, 3, 4]))[1]).toEqual({
      modifier: 'Explode',
      pool: [6, 2, 3, 4],
      origins: [0, 1, 2, null]
    })
  })

  test('[C3.1#13] [C3.1#14] a Count or margin step carries the total; other steps do not', () => {
    const count = stepsOf(recordOf('5d10S{7}', [8, 2, 7, 1, 9]))
    expect(count[1]).toMatchObject({ modifier: 'Count Successes', total: 3 })
    expect(stepsOf(recordOf('1d20ms{15}', [18]))[1]).toMatchObject({
      modifier: 'Margin of Success',
      total: 3
    })
    expect(stepsOf(recordOf('3d6sf{<3}', [1, 4, 2]))[1]?.total).toBeDefined()
    expect(stepsOf(recordOf('4d6L', [1, 2, 3, 4])).every(s => s.total === undefined)).toBe(true)
  })

  test('[C3.1#16] [C3.1#18] one step per modifier in the order they run, even one that changes nothing; arithmetic adds none', () => {
    expect(modifiers(recordOf('4d6R{1}L!', [2, 3, 4, 5, 3]))).toEqual([
      undefined,
      'Reroll',
      'Drop',
      'Explode'
    ])
    const steps = stepsOf(recordOf('2d6+5', [3, 4]))
    expect(steps).toHaveLength(1)
    expect(modifiers(recordOf('4d6LL', [1, 2, 3, 4]))).toEqual([undefined, 'Drop', 'Drop'])
  })

  test('[C3.1#17] a flag with no operand written twice adds one step: 4d6UU', () => {
    expect(modifiers(recordOf('4d6UU', [1, 2, 3, 4]))).toEqual([undefined, 'Unique'])
  })

  test('[C3.1#21] after Drop or Keep the rest keep their order and origins; the earliest tied die goes', () => {
    expect(stepsOf(recordOf('4d6L', [4, 2, 5, 2]))[1]).toEqual({
      modifier: 'Drop',
      pool: [4, 5, 2],
      origins: [0, 2, 3]
    })
    expect(stepsOf(recordOf('4d6K3', [4, 2, 5, 2]))[1]?.origins).toEqual([0, 2, 3])
  })

  test('[C3.1#22] after Sort each die points to its index before sorting, ties in order', () => {
    expect(stepsOf(recordOf('4d6sa', [3, 1, 3, 2]))[1]).toEqual({
      modifier: 'Sort',
      pool: [1, 2, 3, 3],
      origins: [1, 3, 0, 2]
    })
  })

  test('[C3.1#23] 4d6R{<3}L on [1, 5, 4, 4], rerolling the 1 to a 4, has three steps', () => {
    expect(stepsOf(recordOf('4d6R{<3}L', [1, 5, 4, 4, 4]))).toEqual([
      { pool: [1, 5, 4, 4], origins: [null, null, null, null] },
      { modifier: 'Reroll', pool: [4, 5, 4, 4], origins: [0, 1, 2, 3] },
      { modifier: 'Drop', pool: [5, 4, 4], origins: [1, 2, 3] }
    ])
  })

  test('[C3.1#24] [C3.1#25] [C3.1#27] [C3.1#28] [C3.1#29] a node has a kind and a value; dice and numbers', () => {
    const { expression } = recordOf('2d6+5', [3, 4])
    expect(expression).toEqual({
      kind: 'operation',
      operator: '+',
      left: { kind: 'dice', pool: 0, value: 7 },
      right: { kind: 'number', value: 5 },
      value: 12
    })
    // A die expression with string faces has no value
    const strings = recordOf('2d{fire,ice}', [1, 2]).expression as RecordNode & { value: unknown }
    expect(strings.value).toBeNull()
  })

  test('[C3.1#30] [C3.1#31] [C3.1#32] unary minus, parentheses and operations', () => {
    expect(recordOf('-(1d6+2)', [3]).expression).toEqual({
      kind: 'negate',
      operand: {
        kind: 'parenthesis',
        operand: {
          kind: 'operation',
          operator: '+',
          left: { kind: 'dice', pool: 0, value: 3 },
          right: { kind: 'number', value: 2 },
          value: 5
        },
        value: 5
      },
      value: -5
    })
    for (const operator of ['-', '*', '//', '%'] as const) {
      expect(recordOf(`2d6${operator}3`, [3, 4]).expression).toMatchObject({
        kind: 'operation',
        operator
      })
    }
  })

  test('[C3.1#26] [C3.1#33] a function is a node over its argument, whose values may be fractions', () => {
    expect(recordOf('floor((1d6+2)/4)', [3]).expression).toEqual({
      kind: 'function',
      name: 'floor',
      operand: {
        kind: 'operation',
        operator: '/',
        left: {
          kind: 'parenthesis',
          operand: {
            kind: 'operation',
            operator: '+',
            left: { kind: 'dice', pool: 0, value: 3 },
            right: { kind: 'number', value: 2 },
            value: 5
          },
          value: 5
        },
        right: { kind: 'number', value: 4 },
        value: { numerator: 5, denominator: 4 }
      },
      value: 1
    })
  })

  test('[C3.1#34] [C3.1#35] [C3.1#36] [C3.1#38] a pool group has its members and its own steps over their values', () => {
    expect(recordOf('{4d6,3d8}K', [1, 2, 3, 4, 1, 2, 3]).expression).toEqual({
      kind: 'group',
      members: [
        { kind: 'dice', pool: 0, value: 10 },
        { kind: 'dice', pool: 1, value: 6 }
      ],
      steps: [
        { pool: [10, 6], origins: [null, null] },
        { modifier: 'Keep', pool: [10], origins: [0] }
      ],
      value: 10
    })
  })

  test('[C3.1#37] (1d8+4)*2 with the d8 rolling 5', () => {
    const record = recordOf('(1d8+4)*2', [5])
    expect(record.expression).toEqual({
      kind: 'operation',
      operator: '*',
      left: {
        kind: 'parenthesis',
        operand: {
          kind: 'operation',
          operator: '+',
          left: { kind: 'dice', pool: 0, value: 5 },
          right: { kind: 'number', value: 4 },
          value: 9
        },
        value: 9
      },
      right: { kind: 'number', value: 2 },
      value: 18
    })
    expect(stepsOf(record)).toEqual([{ pool: [5], origins: [null] }])
  })

  test('[C3.1#39] a repeated notation has one record for each evaluation', () => {
    const response = evaluate({ id: 1, notation: '4d6Lx2', seedRolls: [1, 2, 3, 4, 5, 6, 1, 2] })
    expect(response.results?.map(r => stepsOf(r.record as RollRecordJson)[0]?.pool)).toEqual([
      [1, 2, 3, 4],
      [5, 6, 1, 2]
    ])
  })
})

describe('11.3 Records in the conformance vectors', () => {
  test('[C4#18] [C4#33] every replayed result vector has a record, and roller gives it', () => {
    const replayed = FILE.vectors.filter(
      v => !v.expectedError && v.unseeded === undefined && v.expectedResults === undefined
    )
    const withRecords = replayed.filter(v => v.expectedRecord !== undefined)
    expect(withRecords.length).toBeGreaterThan(100)
    for (const v of withRecords) {
      expect(judge(v, evaluate(requestFor(v)), { records: true }).record?.passed).toBe(true)
    }
  })

  test('[C4#34] records compare by the members the spec defines, ignoring others', () => {
    const record = recordOf('4d6L', [1, 2, 3, 4])
    const extra = { ...record, note: 'ignored' } as RollRecordJson
    expect(recordDifference(record, extra)).toBeUndefined()
    const reordered = { ...record, pools: [{ steps: [...stepsOf(record)].reverse() }] }
    expect(recordDifference(record, reordered)).toBeDefined()
  })

  test('[C4#36] a vector rolled without its rolls cannot show the profile', () => {
    const v = FILE.vectors.find(x => x.expectedRecord !== undefined)
    if (v === undefined) throw new Error('no vector with a record')
    const outcome = judge(v, { ...evaluate(requestFor(v)), seeded: false }, { records: true })
    expect(outcome.record?.passed).toBe(false)
  })
})
