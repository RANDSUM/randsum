import type { RollConfig } from '@randsum/roller'
import type { GameRollOptions } from '../types'

/**
 * The config a generated game passes to every `roll()` it makes: the caller's
 * `randomFn`, or `Math.random`, the roller's own default.
 */
export function rollConfig(options: GameRollOptions | undefined): RollConfig {
  return { randomFn: options?.randomFn ?? Math.random }
}
