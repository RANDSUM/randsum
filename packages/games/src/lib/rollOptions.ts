import type { RollConfig } from '@randsum/roller'
import type { GameRollOptions } from '../types'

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
