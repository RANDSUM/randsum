/**
 * The claims file: every claim of the spec text, how it is checked, and the
 * claim tests that check any implementation through the adapter protocol. These
 * tests hold the file to the spec text and to its schema, and run every claim
 * test through the reference adapter for @randsum/roller.
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { evaluate } from '../examples/randsum-roller/evaluate'
import { claimOutcomes, judgeTest, requestsFor, runClaims } from '../src/claims'
import type { ClaimTest, ClaimsFile } from '../src/types'
import schema from '../schema/claims.schema.json'
import { extractClaims } from '../scripts/claims-extract'
import file from '../claims/v0.11.0.json'

const CLAIMS = file as ClaimsFile
const SYNC = 'bun packages/notation-spec/scripts/claims-sync.ts'
const sectionOfId = (id: string): string => id.slice(0, id.lastIndexOf('#'))
const ids = new Set(CLAIMS.claims.map(c => c.id))
const cited = new Set(CLAIMS.tests.flatMap(t => t.claims))

describe('claims/v0.11.0.json lists every claim of the spec', () => {
  test('the claims are the spec text, in order', () => {
    const spec = readFileSync(join(import.meta.dir, '..', CLAIMS.spec), 'utf8')
    const fromSpec = extractClaims(spec).map(c => `${c.section}  ${c.text}`)
    const fromFile = CLAIMS.claims.map(c => `${sectionOfId(c.id)}  ${c.text}`)
    expect(fromFile, `The spec text changed: run ${SYNC}`).toEqual(fromSpec)
  })

  test('it is the spec version the vectors are', () => {
    expect(CLAIMS.spec).toBe(`spec/v${CLAIMS.specVersion}.md`)
  })

  test('claim ids are unique, and none reuses a retired id', () => {
    expect(ids.size).toBe(CLAIMS.claims.length)
    expect(CLAIMS.retired.filter(id => ids.has(id))).toEqual([])
  })
})

describe('each claim is checked one way (one conformance entry per claim)', () => {
  test('every claim marked "test" is cited by a claim test', () => {
    const untested = CLAIMS.claims
      .filter(c => c.check === 'test' && !cited.has(c.id))
      .map(c => `${c.id}  ${c.text}`)
    expect(
      untested,
      'Add a claim test citing each, or mark it declaration or document with a reason'
    ).toEqual([])
  })

  test('a claim a test cites is marked "test"', () => {
    const marked = CLAIMS.claims.filter(c => c.check !== 'test' && cited.has(c.id)).map(c => c.id)
    expect(marked).toEqual([])
  })

  test('every claim with no test says why, and only those do', () => {
    CLAIMS.claims.forEach(c => {
      expect(c.reason === undefined, c.id).toBe(c.check === 'test')
    })
  })

  test('every claim a test cites exists', () => {
    expect([...cited].filter(id => !ids.has(id))).toEqual([])
  })
})

describe('claim tests are well formed', () => {
  test('ids are unique and start at 10001, past every vector id', () => {
    const testIds = CLAIMS.tests.map(t => t.id)
    expect(new Set(testIds).size).toBe(testIds.length)
    testIds.forEach(id => expect(id).toBeGreaterThanOrEqual(10001))
  })

  test.each(CLAIMS.tests.map(t => [t.id, t] as const))(
    'test %i has what its kind needs',
    (_, t) => {
      expect(t.claims.length).toBeGreaterThan(0)
      if (t.kind === 'same') {
        expect(t.notations?.length).toBeGreaterThanOrEqual(2)
        expect(t.notation).toBeUndefined()
        expect(t.rolls).toBeDefined()
      } else {
        expect(t.notation).toBeDefined()
        expect(t.notations).toBeUndefined()
      }
      if (t.kind === 'roll') {
        expect(t.rolls).toBeDefined()
        const expectations = [
          t.expectPool,
          t.expectTotal,
          t.expectResults,
          t.expectPoolSize,
          t.expectFaces,
          t.expectDistinct,
          t.expectDraws
        ].filter(e => e !== undefined)
        expect(expectations.length).toBeGreaterThan(0)
      }
      if (t.kind === 'accept') expect(t.rolls).toBeUndefined()
    }
  )

  // A dependency-free check that the file uses only the fields the schema names.
  test('every field is one the schema names', () => {
    Object.keys(CLAIMS).forEach(key => expect(schema.properties).toHaveProperty(key))
    const claimFields = Object.keys(schema.$defs.claim.properties)
    CLAIMS.claims.forEach(c => Object.keys(c).forEach(k => expect(claimFields).toContain(k)))
    const testFields = Object.keys(schema.$defs.test.properties)
    CLAIMS.tests.forEach(t => Object.keys(t).forEach(k => expect(testFields).toContain(k)))
    const checks = schema.$defs.claim.properties.check.enum
    CLAIMS.claims.forEach(c => expect(checks).toContain(c.check))
    const kinds = schema.$defs.test.properties.kind.enum
    CLAIMS.tests.forEach(t => expect(kinds).toContain(t.kind))
  })
})

// The reference implementation must pass every claim test through the same
// protocol any other implementation uses.
describe('@randsum/roller passes every claim test through the reference adapter', () => {
  test('every claim test passes, and every tested claim', async () => {
    const report = await runClaims(CLAIMS, evaluate)
    const failing = report.tests
      .filter(t => t.status !== 'pass')
      .map(t => `#${t.id} ${t.notation}: ${t.reason ?? t.status}`)
    expect(failing).toEqual([])
    expect(report.passed).toBe(true)
    expect(report.claims.filter(c => c.status === 'fail' || c.status === 'skip')).toEqual([])
  })
})

const rollTest = (over: Partial<ClaimTest> = {}): ClaimTest => ({
  id: 10001,
  claims: ['6.5.6#1'],
  kind: 'roll',
  notation: '3d6!',
  rolls: [6, 4, 6, 2, 3],
  expectPool: [6, 4, 6, 2, 3],
  expectTotal: 21,
  ...over
})

describe('requestsFor', () => {
  test('a roll test sends its rolls as seedRolls, and nothing it expects', () => {
    expect(requestsFor(rollTest())).toEqual([
      { id: 10001, notation: '3d6!', seedRolls: [6, 4, 6, 2, 3] }
    ])
  })

  test('[value, sides] pairs send the values, with seedSides only then', () => {
    const [request] = requestsFor(rollTest({ notation: '1d20+1d6', rolls: [[10, 20], 4] }))
    expect(request).toEqual({
      id: 10001,
      notation: '1d20+1d6',
      seedRolls: [10, 4],
      seedSides: [20, 0]
    })
  })

  test('an accept test asks for the random source; a reject test sends rolls only if it has them', () => {
    expect(requestsFor({ id: 10002, claims: ['4.1#1'], kind: 'accept', notation: '4d6' })).toEqual([
      { id: 10002, notation: '4d6', random: true }
    ])
    expect(requestsFor({ id: 10003, claims: ['4.1#7'], kind: 'reject', notation: 'd0' })).toEqual([
      { id: 10003, notation: 'd0' }
    ])
  })

  test('a same test sends one request per notation, each with the same rolls', () => {
    const requests = requestsFor({
      id: 10004,
      claims: ['8.9#1'],
      kind: 'same',
      notations: ['4d6kh3', '4d6K3'],
      rolls: [1, 2, 3, 4]
    })
    expect(requests.map(r => r.notation)).toEqual(['4d6kh3', '4d6K3'])
    expect(requests.map(r => r.seedRolls)).toEqual([
      [1, 2, 3, 4],
      [1, 2, 3, 4]
    ])
  })
})

describe('judgeTest', () => {
  test('a roll test compares each expectation it has', () => {
    expect(judgeTest(rollTest(), [{ pool: [6, 4, 6, 2, 3], total: 21 }]).status).toBe('pass')
    expect(judgeTest(rollTest(), [{ pool: [6, 4, 6, 2], total: 18 }]).reason).toContain('pool')
    expect(judgeTest(rollTest(), [{ error: 'nope' }]).reason).toContain('error')
    expect(
      judgeTest(rollTest(), [{ pool: [6, 4, 6, 2, 3], total: 21, seeded: false }]).status
    ).toBe('fail')
  })

  test('draws are checked when reported, and the test is skipped, not failed, when not', () => {
    const t = rollTest({ expectDraws: 5 })
    expect(judgeTest(t, [{ pool: [6, 4, 6, 2, 3], total: 21 }]).status).toBe('skip')
    expect(judgeTest(t, [{ pool: [6, 4, 6, 2, 3], total: 21, draws: 5 }]).status).toBe('pass')
    expect(judgeTest(t, [{ pool: [6, 4, 6, 2, 3], total: 21, draws: 6 }]).status).toBe('fail')
  })

  test('a reject test passes on an error alone', () => {
    const t: ClaimTest = { id: 10003, claims: ['4.1#7'], kind: 'reject', notation: 'd0' }
    expect(judgeTest(t, [{ error: 'bad' }]).status).toBe('pass')
    expect(judgeTest(t, [{ error: '' }]).status).toBe('fail')
    expect(judgeTest(t, [{ error: 'bad', pool: [1], total: 1 }]).status).toBe('fail')
    expect(judgeTest(t, [{ pool: [1], total: 1 }]).status).toBe('fail')
  })

  test('an accept test needs a result that meets its expectations', () => {
    const t: ClaimTest = {
      id: 10002,
      claims: ['6.5.3#4'],
      kind: 'accept',
      notation: '3d6U',
      expectFaces: [1, 2, 3, 4, 5, 6],
      expectDistinct: true
    }
    expect(judgeTest(t, [{ pool: [1, 5, 3], total: 9, seeded: false }]).status).toBe('pass')
    expect(judgeTest(t, [{ pool: [1, 5, 5], total: 11 }]).reason).toContain('distinct')
    expect(judgeTest(t, [{ pool: [1, 5, 7], total: 13 }]).reason).toContain('faces')
    expect(judgeTest(t, [{ error: 'no' }]).status).toBe('fail')
  })

  test('a same test needs every notation to answer alike', () => {
    const t: ClaimTest = {
      id: 10004,
      claims: ['8.9#1'],
      kind: 'same',
      notations: ['4d6kh3', '4d6K3'],
      rolls: [1, 2, 3, 4]
    }
    expect(
      judgeTest(t, [
        { pool: [2, 3, 4], total: 9 },
        { pool: [2, 3, 4], total: 9 }
      ]).status
    ).toBe('pass')
    expect(judgeTest(t, [{ pool: [2, 3, 4], total: 9 }, { error: 'b' }]).status).toBe('fail')
  })

  test('a same test fails when every notation errors, unless it expects them rejected', () => {
    const t: ClaimTest = {
      id: 10004,
      claims: ['8.9#1'],
      kind: 'same',
      notations: ['4d6kh', '4d6K']
    }
    expect(judgeTest(t, [{ error: 'a' }, { error: 'b' }]).status).toBe('fail')
    const rejected: ClaimTest = { ...t, expectRejected: true }
    expect(judgeTest(rejected, [{ error: 'a' }, { error: 'b' }]).status).toBe('pass')
    expect(
      judgeTest(rejected, [
        { pool: [4], total: 4 },
        { pool: [4], total: 4 }
      ]).status
    ).toBe('fail')
  })

  test('an accept test holds each evaluation of a repeat to its expectations', () => {
    const t: ClaimTest = {
      id: 10005,
      claims: ['6.8.3#1'],
      kind: 'accept',
      notation: '2d6x2',
      expectPoolSize: 2
    }
    const ok = { pool: [1, 2], total: 3 }
    expect(judgeTest(t, [{ results: [ok, ok] }]).status).toBe('pass')
    expect(judgeTest(t, [{ results: [ok, { pool: [1], total: 1 }] }]).status).toBe('fail')
  })
})

describe('claimOutcomes', () => {
  test('a claim fails with any failing test, and is skipped with none run', () => {
    const outcomes = claimOutcomes(
      [
        { id: 'a#1', text: 'a', check: 'test' },
        { id: 'a#2', text: 'b', check: 'test' },
        { id: 'a#3', text: 'c', check: 'document', reason: 'r' }
      ],
      [
        { id: 10001, kind: 'roll', notation: 'x', claims: ['a#1'], status: 'pass' },
        { id: 10002, kind: 'roll', notation: 'y', claims: ['a#1'], status: 'fail' }
      ]
    )
    expect(outcomes.map(o => o.status)).toEqual(['fail', 'skip', 'document'])
  })
})

describe('the reference adapter', () => {
  test('rolls a request with no values at random, so a wrongly accepted notation gives a result', () => {
    const response = evaluate({ id: 1, notation: '2d6' })
    expect(response.error).toBeUndefined()
    expect(response.pool?.length).toBe(2)
    expect(response.seeded).toBe(false)
  })

  test('rolls at random when the values run out, so a shortfall is never a rejection', () => {
    const response = evaluate({ id: 1, notation: '3d6', seedRolls: [4] })
    expect(response.error).toBeUndefined()
    expect(response.pool?.length).toBe(3)
    expect(response.seeded).toBe(false)
  })

  test('replays the values it is given', () => {
    const response = evaluate({ id: 1, notation: '2d6', seedRolls: [4, 5] })
    expect(response).toMatchObject({ pool: [4, 5], total: 9, draws: 2 })
    expect(response.seeded).toBeUndefined()
  })
})
