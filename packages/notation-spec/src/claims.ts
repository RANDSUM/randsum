import type { AdapterResponse, Evaluate, VectorRequest } from './runner'
import type { Claim, ClaimTest, ClaimsFile, ExpectedResult } from './types'

/** pass, fail, or skipped: it needs `draws`, which the adapter does not report. */
export type TestStatus = 'pass' | 'fail' | 'skip'

export interface TestOutcome {
  readonly id: number
  readonly kind: ClaimTest['kind']
  readonly notation: string
  readonly claims: readonly string[]
  readonly status: TestStatus
  readonly reason?: string
}

/**
 * A claim's result: `pass` when every test that cites it passes, `fail` when any
 * fails, `skip` when none fails but one was skipped, and for a claim no test can
 * check, its `check` (`declaration` or `document`).
 */
export type ClaimStatus = TestStatus | 'declaration' | 'document'

export interface ClaimOutcome {
  readonly id: string
  readonly status: ClaimStatus
  /** The failing or skipped tests that cite it. */
  readonly tests: readonly number[]
}

export interface ClaimsReport {
  readonly specVersion: string
  readonly tests: readonly TestOutcome[]
  readonly claims: readonly ClaimOutcome[]
  /** True when no test failed and none was skipped. */
  readonly passed: boolean
}

/** JSON for a message, with long arrays cut short: a limit test's pool can hold 1001 dice. */
const show = (value: unknown): string => {
  if (Array.isArray(value) && value.length > 12) {
    return `[${value
      .slice(0, 10)
      .map(v => JSON.stringify(v))
      .join(',')},... ${value.length} values]`
  }
  return JSON.stringify(value) ?? 'nothing'
}

const notationOf = (test: ClaimTest): string => test.notation ?? test.notations?.join(' = ') ?? ''

/**
 * The requests for a test: one per notation. The rolls go in `seedRolls`, in the
 * order they are drawn, so an adapter that reads only the vector fields replays
 * them; `seedSides` gives each one's die size where the notation mixes sizes.
 */
export function requestsFor(test: ClaimTest): readonly VectorRequest[] {
  const notations = test.notations ?? (test.notation === undefined ? [] : [test.notation])
  const rolls = test.rolls ?? []
  const values = rolls.map(roll => (typeof roll === 'number' ? roll : roll[0]))
  const mixed = rolls.some(roll => typeof roll !== 'number')
  const sides = mixed
    ? { seedSides: rolls.map(roll => (typeof roll === 'number' ? 0 : roll[1])) }
    : {}
  return notations.map(notation => {
    if (test.kind === 'accept') return { id: test.id, notation, random: true }
    if (test.kind === 'reject' && test.rolls === undefined) return { id: test.id, notation }
    return { id: test.id, notation, seedRolls: values, ...sides }
  })
}

function sameValues(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i])
}

function resultsFailure(
  expected: readonly ExpectedResult[],
  response: AdapterResponse
): string | undefined {
  const { results } = response
  if (!Array.isArray(results)) return `expected "results", got ${show(results)}`
  if (results.length !== expected.length) {
    return `expected ${expected.length} results, got ${results.length}`
  }
  const index = expected.findIndex((want, i) => {
    const got = results[i] ?? {}
    return !Array.isArray(got.pool) || !sameValues(got.pool, want.pool) || got.total !== want.total
  })
  return index === -1
    ? undefined
    : `result ${index + 1}: expected ${show(expected[index])}, got ${show(results[index])}`
}

/** Why a response fails a `roll` or `accept` test (draws aside), or undefined. */
function resultFailure(test: ClaimTest, response: AdapterResponse): string | undefined {
  if (typeof response.error === 'string') return `expected a result, got error: ${response.error}`
  if (test.kind === 'roll' && response.seeded === false) {
    return 'expected the rolls to be replayed, got seeded: false'
  }
  if (test.expectResults !== undefined) return resultsFailure(test.expectResults, response)
  if (test.kind === 'accept' && Array.isArray(response.results)) {
    // A repeated notation rolled at random: each evaluation meets the expectations.
    const failures = response.results.map((result, i) => {
      const why = poolFailure(test, { pool: result.pool, total: result.total })
      return why === undefined ? undefined : `result ${i + 1}: ${why}`
    })
    return failures.find(why => why !== undefined)
  }
  return poolFailure(test, response)
}

/** Why one pool and total fail the test's `expect*` fields, or undefined. */
function poolFailure(test: ClaimTest, response: AdapterResponse): string | undefined {
  if (!Array.isArray(response.pool)) return `expected a pool array, got ${show(response.pool)}`
  const { pool } = response
  const faces = test.expectFaces
  const stray = faces === undefined ? undefined : pool.find(value => !faces.includes(value))
  if (stray !== undefined) return `${show(stray)} is not one of the faces ${show(faces)}`
  if (test.expectDistinct === true && new Set(pool).size !== pool.length) {
    return `expected distinct values, got ${show(pool)}`
  }
  if (test.expectPool !== undefined && !sameValues(pool, test.expectPool)) {
    return `expected pool ${show(test.expectPool)}, got ${show(pool)}`
  }
  if (test.expectPoolSize !== undefined && pool.length !== test.expectPoolSize) {
    return `expected ${test.expectPoolSize} dice, got ${show(pool)}`
  }
  const total = response.total ?? null
  if (test.expectTotal !== undefined && total !== test.expectTotal) {
    return `expected total ${show(test.expectTotal)}, got ${show(total)}`
  }
  return undefined
}

/** The comparable part of an answer, for `same` tests. */
function answerOf(response: AdapterResponse): string {
  if (typeof response.error === 'string') return 'an error'
  if (response.results !== undefined) return `results ${show(response.results)}`
  return `pool ${show(response.pool)} total ${show(response.total ?? null)}`
}

/** Judge a test from the responses to `requestsFor(test)`, in order. */
export function judgeTest(test: ClaimTest, responses: readonly AdapterResponse[]): TestOutcome {
  const base = { id: test.id, kind: test.kind, notation: notationOf(test), claims: test.claims }
  const fail = (reason: string): TestOutcome => ({ ...base, status: 'fail', reason })
  const bad = responses.find(r => r.error !== undefined && typeof r.error !== 'string')
  if (bad !== undefined) return fail(`"error" must be a string, got ${show(bad.error)}`)
  const [first = {}] = responses
  if (test.kind === 'same') {
    const answers = responses.map(answerOf)
    const rejected = answers[0] === 'an error'
    if (rejected !== (test.expectRejected === true)) {
      return fail(
        rejected
          ? `${show(test.notations?.[0])} gave an error, so the test compares nothing`
          : `expected every notation to be rejected, ${show(test.notations?.[0])} gave ${answers[0]}`
      )
    }
    const differs = answers.findIndex(a => a !== answers[0])
    if (differs !== -1) {
      return fail(
        `${show(test.notations?.[0])} gave ${answers[0]}, ${show(test.notations?.[differs])} gave ${answers[differs]}`
      )
    }
    return { ...base, status: 'pass' }
  }
  const reason =
    test.kind === 'reject'
      ? typeof first.error === 'string' && first.error !== ''
        ? first.pool === undefined && first.total === undefined && first.results === undefined
          ? undefined
          : 'expected an error alone, got a result with it'
        : `expected an error, got ${answerOf(first)}`
      : resultFailure(test, first)
  if (reason !== undefined) return fail(reason)
  if (test.expectDraws === undefined) return { ...base, status: 'pass' }
  if (first.draws === undefined) {
    return { ...base, status: 'skip', reason: 'the adapter does not report "draws"' }
  }
  return first.draws === test.expectDraws
    ? { ...base, status: 'pass' }
    : fail(`expected ${test.expectDraws} values drawn, got ${show(first.draws)}`)
}

/** Each claim's status from the outcomes of the tests that cite it. */
export function claimOutcomes(
  claims: readonly Claim[],
  outcomes: readonly TestOutcome[]
): readonly ClaimOutcome[] {
  const citing = new Map<string, TestOutcome[]>()
  outcomes.forEach(o => o.claims.forEach(id => citing.set(id, [...(citing.get(id) ?? []), o])))
  return claims.map(claim => {
    if (claim.check !== 'test') return { id: claim.id, status: claim.check, tests: [] }
    const tests = citing.get(claim.id) ?? []
    const failing = tests.filter(t => t.status === 'fail').map(t => t.id)
    if (failing.length > 0) return { id: claim.id, status: 'fail', tests: failing }
    const skipped = tests.filter(t => t.status === 'skip').map(t => t.id)
    if (skipped.length > 0 || tests.length === 0) {
      return { id: claim.id, status: 'skip', tests: skipped }
    }
    return { id: claim.id, status: 'pass', tests: [] }
  })
}

async function ask(evaluate: Evaluate, request: VectorRequest): Promise<AdapterResponse> {
  return Promise.resolve()
    .then(() => evaluate(request))
    .catch(
      (error: unknown): AdapterResponse => ({
        error: `adapter failed: ${error instanceof Error ? error.message : String(error)}`
      })
    )
}

/** Run every claim test in `file` through `evaluate`, one request at a time. */
export async function runClaims(file: ClaimsFile, evaluate: Evaluate): Promise<ClaimsReport> {
  const tests: TestOutcome[] = []
  for (const test of file.tests) {
    const responses: AdapterResponse[] = []
    for (const request of requestsFor(test)) responses.push(await ask(evaluate, request))
    const crashed = responses.find(r => r.error?.startsWith('adapter failed:') === true)
    tests.push(
      crashed === undefined
        ? judgeTest(test, responses)
        : {
            id: test.id,
            kind: test.kind,
            notation: notationOf(test),
            claims: test.claims,
            status: 'fail',
            reason: crashed.error ?? 'adapter failed'
          }
    )
  }
  const claims = claimOutcomes(file.claims, tests)
  return {
    specVersion: file.specVersion,
    tests,
    claims,
    passed: tests.every(t => t.status === 'pass')
  }
}

/** A plain-text summary of a claims report. */
export function formatClaimsReport(report: ClaimsReport): string {
  const count = (status: ClaimStatus): number =>
    report.claims.filter(c => c.status === status).length
  const tested = report.claims.filter(c => ['pass', 'fail', 'skip'].includes(c.status)).length
  const lines = [
    `RDN ${report.specVersion} claims: ${count('pass')}/${tested} tested claims pass (${report.tests.length} tests)`,
    `  ${count('fail')} failing, ${count('skip')} skipped, ${count('declaration')} for the implementation to declare, ${count('document')} about the document`
  ]
  const failing = report.tests.filter(t => t.status === 'fail')
  if (failing.length > 0) {
    lines.push('', 'Failing claim tests:')
    failing.forEach(t =>
      lines.push(`  #${t.id} [${t.claims.join(' ')}] ${t.notation}: ${t.reason ?? 'failed'}`)
    )
  }
  const skipped = report.tests.filter(t => t.status === 'skip').map(t => `#${t.id}`)
  if (skipped.length > 0) {
    lines.push('', `Skipped (report "draws" to run them): ${skipped.join(', ')}`)
  }
  return `${lines.join('\n')}\n`
}
