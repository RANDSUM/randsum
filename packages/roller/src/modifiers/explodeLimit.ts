import type { ExplodeLimitOptions } from '../notation/types'
import { DEFAULT_EXPLOSION_DEPTH } from '../lib/constants'
import { ModifierError } from '../errors'
import { explodeLimitSchema } from '../notation/definitions/explodeLimit'
import type { ModifierDefinition } from './schema'
import { buildExplosionTrigger } from './shared/conditionMatch'

export const explodeLimitModifier: ModifierDefinition<ExplodeLimitOptions> = {
  ...explodeLimitSchema,
  requiresRollFn: true,
  requiresParameters: true,

  validate: options => {
    if (!Number.isInteger(options.limit) || options.limit < 1) {
      throw new ModifierError('explodeLimit', 'The explosion limit must be a positive integer', {
        path: 'modifiers.explodeLimit.limit',
        value: options.limit
      })
    }
  },

  apply: (rolls, options, ctx) => {
    const { rollOne, parameters } = ctx
    const trigger = buildExplosionTrigger(options.on ?? true)
    // Explosions chain as Explode's do, one die finished before the next, until
    // `limit` new dice have joined the pool (RDN 6.5.6); a chain also stops at
    // the per-die safety limit (RDN 9.1).
    const budget = { left: options.limit }
    const chain = (depth: number): number[] => {
      if (budget.left <= 0 || depth >= DEFAULT_EXPLOSION_DEPTH) return []
      budget.left -= 1
      const next = rollOne()
      return trigger(next, parameters.sides) ? [next, ...chain(depth + 1)] : [next]
    }
    const explosions = rolls
      .filter(roll => trigger(roll, parameters.sides))
      .map(from => ({ from, rolls: chain(0) }))
      .filter(explosion => explosion.rolls.length > 0)
    return { rolls: [...rolls, ...explosions.flatMap(e => e.rolls)], explosions }
  }
}
