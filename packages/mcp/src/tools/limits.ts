import { exceedsLimits } from '@randsum/roller/results'

/** Most random draws one roll may make once explosions and rerolls are added. */
export const MAX_DRAWS = 10_000

/** Why `notation` asks for more dice than a model or an API response should carry, if it does. */
export function limitProblem(notation: string): string | undefined {
  return exceedsLimits(notation, { maxTotalDice: 1000, maxPools: 100, maxSides: 10_000 })
}
