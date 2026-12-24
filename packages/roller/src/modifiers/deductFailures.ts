import type { ComparisonOptions } from '../notation/types'
import { deductFailuresSchema } from '../notation/definitions/deductFailures'
import { matchesComparison } from '../lib/comparison/matchesComparison'
import type { ModifierDefinition } from './schema'

export const deductFailuresModifier: ModifierDefinition<ComparisonOptions> = {
  ...deductFailuresSchema,
  mutatesRolls: false as const,

  apply: (rolls, options) => ({
    rolls,
    // Each failure counts as -1 in place of its value; every other die as itself.
    transformTotal: (_total, current) =>
      current.reduce((sum, r) => sum + (matchesComparison(r, options) ? -1 : r), 0)
  })
}
