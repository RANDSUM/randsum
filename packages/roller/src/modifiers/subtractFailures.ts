import type { ComparisonOptions } from '../notation/types'
import { subtractFailuresSchema } from '../notation/definitions/subtractFailures'
import { matchesComparison } from '../lib/comparison/matchesComparison'
import type { ModifierDefinition } from './schema'

export const subtractFailuresModifier: ModifierDefinition<ComparisonOptions> = {
  ...subtractFailuresSchema,
  mutatesRolls: false as const,

  apply: (rolls, options) => ({
    rolls,
    // Each failure counts as its negative value; every other die as itself.
    transformTotal: (_total, current) =>
      current.reduce((sum, r) => sum + (matchesComparison(r, options) ? -r : r), 0)
  })
}
