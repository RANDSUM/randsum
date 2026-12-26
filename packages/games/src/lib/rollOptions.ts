import type { RollArgument, RollConfig, RollExpression, RollerRollResult } from '@randsum/roller'
import { roll as executeRoll } from '@randsum/roller/roll'
import type { GameRollOptions } from '../types'
import { SchemaError } from './errors'

/**
 * The config a generated game passes to every `roll()` it makes: the caller's
 * `randomFn`, or `Math.random`, the roller's own default.
 */
export function rollConfig(options: GameRollOptions | undefined): RollConfig {
  return { randomFn: options?.randomFn ?? Math.random }
}

/** A number as an added term of notation: `+3`, `-2`, `+0`. */
export function signed(value: number): string {
  return value === 0 ? '' : value < 0 ? String(value) : `+${value}`
}

/**
 * Every roll a game makes, kept so its result can be explained and repeated:
 * each notation's expression and every face drawn, in the order rolled.
 */
export interface GameRollLog {
  readonly expressions: RollExpression[]
  readonly draws: number[]
  /**
   * Rolls one notation with the caller's random source, and logs it. Generated
   * games build notation at run time (`4d{-1,0,1}+2`), which the roller checks
   * as it parses, so any string is taken here.
   */
  readonly roll: (notation: RollArgument | string) => RollerRollResult
  /** A numeric roll's total; a roll of string faces has none, which is a spec error here. */
  readonly total: (result: RollerRollResult) => number
}

export function gameRoll(options: GameRollOptions | undefined): GameRollLog {
  const config = rollConfig(options)
  const expressions: RollExpression[] = []
  const draws: number[] = []
  return {
    expressions,
    draws,
    roll: notation => {
      const result = executeRoll(notation as RollArgument, config)
      expressions.push(...result.expressions)
      draws.push(...result.draws)
      return result
    },
    total: result => {
      if (result.total === null) {
        throw new SchemaError(
          'Dice with string faces have no total (RDN 4.2), so they cannot be summed or looked up',
          'INVALID_INPUT_TYPE'
        )
      }
      return result.total
    }
  }
}
