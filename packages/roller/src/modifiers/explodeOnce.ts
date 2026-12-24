import type { ComparisonOptions } from '../notation/types'
import { explodeOnceSchema } from '../notation/definitions/explodeOnce'
import type { ModifierDefinition } from './schema'
import { buildExplosionTrigger } from './shared/conditionMatch'

export const explodeOnceModifier: ModifierDefinition<boolean | ComparisonOptions> = {
  ...explodeOnceSchema,
  requiresRollFn: true,
  requiresParameters: true,

  apply: (rolls, options, ctx) => {
    const { rollOne, parameters } = ctx
    const trigger = buildExplosionTrigger(options)
    // Each die that matches adds one new die, which never explodes itself.
    const explosions = rolls
      .filter(roll => trigger(roll, parameters.sides))
      .map(from => ({ from, rolls: [rollOne()] }))
    return { rolls: [...rolls, ...explosions.flatMap(e => e.rolls)], explosions }
  }
}
