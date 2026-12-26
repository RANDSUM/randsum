import { describe, expect, test } from 'bun:test'
import { generateCode } from '../../src/lib'
import type { RandSumSpec } from '../../src/lib'
import { compileSpec } from './helpers/compileSpec'

const fields = (r: unknown): Record<string, unknown> => r as Record<string, unknown>

function spec(announce: unknown): RandSumSpec {
  return {
    $schema: 'https://randsum.dev/schemas/v1/randsum.json',
    name: 'Announce Test',
    shortcode: 'announce-test',
    game_url: 'https://example.com',
    roll: {
      inputs: {
        target: { type: 'integer', optional: true },
        quiet: { type: 'boolean', default: false }
      },
      dice: { pool: { sides: 6 }, quantity: 1 },
      resolve: 'sum',
      outcome: {
        ranges: [
          { min: 4, max: 6, result: 'high' },
          { min: 1, max: 3, result: 'low' }
        ]
      },
      announce
    }
  } as RandSumSpec
}

const GOOD = {
  target: { input: 'target', operator: '>' },
  effectsOff: { input: 'quiet' },
  results: {
    high: { headline: { default: 'High ${total}', success: 'Beat it' }, effects: { gold: 2 } },
    low: { headline: 'Low ${total}', effects: { gold: -1 } }
  }
}

describe('announce', () => {
  test('a strict target, templated headlines and effects', async () => {
    const game = await compileSpec(spec(GOOD))
    const randomFn = (): number => 0.9999
    const beat = fields(game['roll']!({ target: 5 }, { randomFn }))
    expect(beat['total']).toBe(6)
    expect(beat['success']).toBe(true)
    expect(beat['margin']).toBe(1)
    expect(beat['headline']).toBe('Beat it')
    expect(beat['effects']).toEqual({ gold: 2 })
    const tie = fields(game['roll']!({ target: 6 }, { randomFn }))
    expect(tie['success']).toBe(false)
    expect(tie['headline']).toBe('High 6')
    const quiet = fields(game['roll']!({ quiet: true }, { randomFn: () => 0 }))
    expect(quiet['headline']).toBe('Low 1')
    expect(quiet['effects']).toEqual({})
  })

  test('quotes a resource name that is not an identifier', async () => {
    const odd = {
      results: {
        high: { headline: 'High', effects: { 'hit-points': -1 } },
        low: { headline: 'Low' }
      }
    }
    const game = await compileSpec(spec(odd))
    const high = fields(game['roll']!({}, { randomFn: () => 0.9999 }))
    expect(high['effects']).toEqual({ 'hit-points': -1 })
  })

  test('announce() repeats a saved roll and refuses a misread input', async () => {
    const game = await compileSpec(spec(GOOD))
    const announce = game['announce'] as (base: unknown, input?: unknown) => unknown
    expect(fields(announce({ total: 6, result: 'high' }, { target: 5 }))['headline']).toBe(
      'Beat it'
    )
    expect(() => announce({ total: 6, result: 'high' }, 5)).toThrow('takes an input object')
    expect(() => announce({ total: 6, result: 'high' }, { quiet: 'false' })).toThrow(
      'must be true or false'
    )
  })

  test('a block that reads no input gives announce() no input parameter', async () => {
    const code = await generateCode(spec({ results: GOOD.results }))
    expect(code).toContain(
      'return { ...base, expressions: log.expressions, draws: log.draws, ...announce(base) }'
    )
    expect(code).not.toMatch(/export function announce\([^)]*input/)
  })

  test('types the effects by the resources the spec names', async () => {
    expect(await generateCode(spec(GOOD))).toContain("GameRollAnnouncement<'gold'>")
  })

  test('rejects a result the roll never returns, or one left out', async () => {
    const extra = { results: { ...GOOD.results, middle: { headline: 'x' } } }
    await expect(generateCode(spec(extra))).rejects.toThrow('"middle"')
    const missing = { results: { high: GOOD.results.high } }
    await expect(generateCode(spec(missing))).rejects.toThrow('"low"')
  })

  test('rejects a target or effectsOff of the wrong type', async () => {
    await expect(
      generateCode(spec({ ...GOOD, target: { input: 'quiet', operator: '>=' } }))
    ).rejects.toThrow('integer')
    await expect(generateCode(spec({ ...GOOD, effectsOff: { input: 'target' } }))).rejects.toThrow(
      'boolean'
    )
  })
})
