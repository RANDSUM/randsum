import type { ModifierLog, ModifierOptions } from '../types'
import type {
  ModifierContext,
  ModifierValidationContext,
  RegistryProcessResult,
  TotalTransformer
} from './schema'
import { MODIFIERS_BY_NAME, RANDSUM_MODIFIERS } from './definitions'
import { createArithmeticLog, createModifierLog } from './log'
import { modifiersInOrder } from '../notation/definitions'
import { ModifierError } from '../errors'

/** Every modifier name, in priority order (execution follows the options key order). */
export const MODIFIER_ORDER: readonly (keyof ModifierOptions)[] = Object.freeze(
  RANDSUM_MODIFIERS.map(m => m.name)
)

/**
 * Apply a single modifier by name.
 */
export function applyModifier(
  name: keyof ModifierOptions,
  options: ModifierOptions[keyof ModifierOptions],
  rolls: number[],
  ctx: ModifierContext
): { rolls: number[]; log: ModifierLog | null; transformTotal?: TotalTransformer } {
  if (options === undefined) {
    return { rolls, log: null }
  }

  const modifier = MODIFIERS_BY_NAME[name]

  // A modifier throws ModifierError (with context) for bad input; anything else
  // is a bug and propagates unchanged rather than being reported as user error.
  const initialRolls = [...rolls]
  const applied = modifier.apply(rolls, options, ctx)
  const log =
    modifier.mutatesRolls === false
      ? createArithmeticLog(name, options)
      : createModifierLog(
          name,
          options,
          initialRolls,
          applied.rolls,
          applied.replacements,
          applied.explosions
        )

  return applied.transformTotal
    ? { rolls: applied.rolls, log, transformTotal: applied.transformTotal }
    : { rolls: applied.rolls, log }
}

/**
 * Apply all modifiers in the order the options object lists them.
 */
export function applyAllModifiers(
  modifiers: ModifierOptions,
  initialRolls: number[],
  ctx: ModifierContext
): RegistryProcessResult {
  // Push into local accumulators instead of rebuilding logs/transformers arrays
  // via spread on every modifier (which was O(n^2) in the number of modifiers).
  // Rolls are threaded through the fold's return value — O(1) reassignment, no
  // per-step spread.
  const logs: ModifierLog[] = []
  const totalTransformers: TotalTransformer[] = []

  // In the options object's own key order: a parsed notation lists its modifiers
  // left to right, as written.
  const rolls = modifiersInOrder(modifiers).reduce<number[]>(
    (currentRolls, { name }) => {
      const options = modifiers[name]
      if (options === undefined) {
        return currentRolls
      }

      const result = applyModifier(name, options, currentRolls, ctx)
      if (result.log) {
        logs.push(result.log)
      }
      if (result.transformTotal) {
        totalTransformers.push(result.transformTotal)
      }
      return result.rolls
    },
    [...initialRolls]
  )

  return { rolls, logs, totalTransformers }
}

/**
 * Validate all modifiers against roll context.
 */
export function validateModifiers(
  modifiers: ModifierOptions,
  rollContext: ModifierValidationContext
): void {
  // A count replaces the total, so a Scale modifier listed before it would be lost.
  const order = modifiersInOrder(modifiers)
  const countAt = order.findIndex(schema => schema.name === 'count')
  const lost = order.slice(0, Math.max(countAt, 0)).find(schema => schema.category === 'Scale')
  if (lost !== undefined) {
    throw new ModifierError(
      lost.name,
      `"${lost.name}" comes before count, which would replace it`,
      {
        path: `modifiers.${lost.name}`
      }
    )
  }
  // The wild die is the pool's last die; a Drop or Keep before it could remove it.
  const wildAt = order.findIndex(schema => schema.name === 'wildDie')
  const filterAt = order.findIndex(schema => schema.category === 'Filter')
  if (modifiers.wildDie === true && filterAt >= 0 && filterAt < wildAt) {
    throw new ModifierError(
      'wildDie',
      '"wildDie" comes after a drop or keep, which could remove it',
      {
        path: 'modifiers.wildDie'
      }
    )
  }
  // Keep, then Drop: the drop works on the dice kept, and must leave one of them.
  const keepAt = order.findIndex(schema => schema.name === 'keep')
  const dropAt = order.findIndex(schema => schema.name === 'drop')
  const kept = modifiers.keep?.highest ?? modifiers.keep?.lowest
  const dropped = (modifiers.drop?.lowest ?? 0) + (modifiers.drop?.highest ?? 0)
  if (kept !== undefined && keepAt < dropAt && dropped >= kept) {
    throw new ModifierError('drop', `Cannot drop ${dropped} of the ${kept} dice kept`, {
      path: 'modifiers.drop',
      value: modifiers.drop
    })
  }
  // A negative plus is written `-N`, a minus too: with a total modifier between
  // them they would be one split repeat, which notation cannot hold (RDN 6.9).
  // Sort only orders the dice for display, so it does not come between them.
  const totals = order.filter(schema => schema.category !== 'Order')
  const plusAt = totals.findIndex(schema => schema.name === 'plus')
  const minusAt = totals.findIndex(schema => schema.name === 'minus')
  if ((modifiers.plus ?? 0) < 0 && minusAt >= 0 && Math.abs(plusAt - minusAt) > 1) {
    throw new ModifierError('plus', 'a negative plus and a minus must be next to each other', {
      path: 'modifiers.plus'
    })
  }
  for (const modifier of RANDSUM_MODIFIERS) {
    const options = modifiers[modifier.name]
    if (options !== undefined && modifier.validate) {
      modifier.validate(options, rollContext)
    }
  }
}
