import type { RollArgument, RollConfig, RollExpression, RollRecord } from '@randsum/roller'
import { suggestNotationFix } from '@randsum/roller'
import { ERROR_CODES, RandsumError } from '@randsum/roller/errors'
import { roll } from '@randsum/roller/roll'
import { isDiceNotation } from '@randsum/roller/validate'
import { createSeededRandom } from '@randsum/roller/random'
import { cappedRandom, wordFaces } from '@randsum/roller/results'
import { limitProblem, MAX_DRAWS } from './limits'

/** Input for the `roll` tool handler. */
export interface RollToolInput {
  readonly notation: string
  readonly seed?: number | undefined
}

/** Result for a single dice pool within a roll. */
export interface RollPoolResult {
  readonly notation: string
  /** Every die as first rolled, before modifiers: dropped and rerolled dice included. */
  readonly initialRolls: readonly number[]
  readonly rolls: readonly number[]
  /** What the dice that count show, when their faces are words. */
  readonly faces?: readonly string[]
  /** The pool's total, or null when its faces are words, which have no total (RDN 4.2) */
  readonly total: number | null
  readonly description: string
}

/** Structured result returned by the `roll` tool handler. */
export interface RollToolResult {
  readonly notation: string
  /** The combined total, or null when the dice have words on their faces (RDN 4.2) */
  readonly total: number | null
  readonly pools: readonly RollPoolResult[]
  readonly description: string
}

/**
 * Rolls dice from RANDSUM notation, optionally with a deterministic seed.
 *
 * Throws with a suggestion when the notation is invalid.
 */
export function rollNotation(input: RollToolInput): RollToolResult {
  return rollNotationWithRecords(input).result
}

/**
 * `rollNotation`, plus the roller's full record of each pool: every die
 * before and after each modifier. The MCP tool hands the records to its UI
 * view, which draws the steps; the model and the REST API get only the result.
 */
export function rollNotationWithRecords(input: RollToolInput): {
  readonly result: RollToolResult
  readonly records: readonly RollRecord[]
  readonly expressions: readonly RollExpression[]
} {
  if (!isDiceNotation(input.notation)) {
    const suggestion = suggestNotationFix(input.notation)
    const base = `Invalid dice notation: "${input.notation}"`
    // A RandsumError, so the MCP result reports its INVALID_NOTATION code.
    throw new RandsumError(
      suggestion ? `${base}. Did you mean \`${suggestion}\`?` : base,
      ERROR_CODES.INVALID_NOTATION,
      { notation: input.notation }
    )
  }

  const problem = limitProblem(input.notation)
  if (problem !== undefined) {
    throw new RandsumError(problem, ERROR_CODES.ROLL_ERROR, { notation: input.notation })
  }

  const source = input.seed !== undefined ? createSeededRandom(input.seed) : undefined
  const config: RollConfig = { randomFn: cappedRandom(MAX_DRAWS, source) }
  const result = roll(input.notation as RollArgument, config)

  const pools: RollPoolResult[] = result.rolls.map(record => {
    const faces = wordFaces(record)
    return {
      notation: record.notation,
      initialRolls: record.initialRolls,
      rolls: record.rolls,
      ...(faces === undefined ? {} : { faces }),
      total: record.total,
      description: record.description.join(', ')
    }
  })

  return {
    result: {
      notation: input.notation,
      total: result.total,
      pools,
      description: pools.map(pool => pool.description).join('; ')
    },
    records: result.rolls,
    expressions: result.expressions
  }
}
