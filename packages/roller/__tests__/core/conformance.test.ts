// The roller's core against the shared RDN conformance suite: every vector must
// pass at Level 4 (spec Section 11.5), and every claim test must pass.
import { describe, expect, test } from 'bun:test'
import {
  type ClaimsFile,
  type ConformanceFile,
  runClaims,
  runConformance
} from '@randsum/notation-spec'
import claimsFile from '@randsum/notation-spec/claims/v0.11.0.json'
import vectorsFile from '@randsum/notation-spec/vectors/v0.11.0.json'
import { respond } from '../../conformance/respond'

/**
 * Claim tests the suite has since corrected, until a release carries the fix.
 * 10427 wrote its zero divisor as `02`, which Section 8.4 reads as 2; RANDSUM/notation-spec
 * now writes `00`.
 */
const ERRATA: ReadonlySet<number> = new Set([10427])

describe('the core against the RDN conformance suite', () => {
  test('passes every vector, at Level 4', async () => {
    const report = await runConformance(vectorsFile as ConformanceFile, respond)
    const failing = report.outcomes
      .filter(o => !o.passed)
      .map(o => `#${o.id} ${o.notation}: ${o.reason}`)
    expect(failing).toEqual([])
    expect(report.highestLevel).toBe(4)
  })

  test('passes every claim test', async () => {
    const report = await runClaims(claimsFile as ClaimsFile, respond)
    const failing = report.tests
      .filter(t => t.status !== 'pass' && !ERRATA.has(t.id))
      .map(t => `#${t.id} ${t.notation}: ${t.reason}`)
    expect(failing).toEqual([])
  })
})
