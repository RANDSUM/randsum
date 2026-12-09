import { describe, expect, test } from 'bun:test'
import { generateCode } from '../../src/lib'
import { compileSpec } from './helpers/compileSpec'

const NUMERIC_SPEC = {
  $schema: 'https://randsum.dev/schemas/v1/randsum.json',
  name: 'Numeric Test',
  shortcode: 'test-num',
  game_url: 'https://example.com',
  roll: {
    inputs: { modifier: { type: 'integer' as const, default: 0 } },
    dice: { pool: { sides: 20 }, quantity: 1 },
    resolve: 'sum' as const,
    postResolveModifiers: [{ add: { $input: 'modifier' } }]
    // no outcome field
  }
}

describe('numeric result (no outcome field)', () => {
  test('result is the numeric total, not a string', async () => {
    const game = await compileSpec(NUMERIC_SPEC)
    const r = game['roll']!({ modifier: 5 })
    expect(typeof r.result).toBe('number')
    expect(r.result).toBe(r.total)
    expect(r.total).toBeGreaterThanOrEqual(6)
    expect(r.total).toBeLessThanOrEqual(25)
  })

  test('codegen emits prefixed number result type for no-outcome roll', async () => {
    const code = await generateCode(NUMERIC_SPEC)
    expect(code).toContain('TestNumRollResult = number')
    expect(code).not.toContain('export type RollResult = TestNumRollResult')
  })

  test('codegen re-exports GameRollOptions, GameRollResult, RollRecord, SchemaError, and SchemaErrorCode', async () => {
    const code = await generateCode(NUMERIC_SPEC)
    expect(code).toContain('export { SchemaError }')
    expect(code).toContain(
      'export type { GameRollOptions, GameRollResult, RollRecord, SchemaErrorCode }'
    )
  })
})
