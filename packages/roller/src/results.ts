// The ./results subpath: plain readings of a roll that apps otherwise dig out
// of records by hand, and the size limits a public surface puts on notation.
import { notationToOptions } from './notation/parse/notationToOptions'
import type { RollRecord, RollerRollResult } from './types/results'

/**
 * The dice a modifier took away, in the order they went: dropped dice, and the
 * first faces of rerolled ones. Show them struck through beside `record.rolls`,
 * the dice that count.
 *
 * @example
 * ```ts
 * const [pool] = roll('4d6L').rolls
 * removedDice(pool) // [2]
 * ```
 */
export function removedDice(record: RollRecord): number[] {
  return record.modifierLogs.flatMap(log => log.removed)
}

/**
 * The most a roll's dice could have shown: each pool's quantity times its
 * sides, less the fewest a subtracted pool can take away. Modifiers and flat
 * numbers are left out. Daggerheart adds this to a critical's damage.
 *
 * @example
 * ```ts
 * const damage = roll('2d8+3')
 * damage.total + diceMaximum(damage) // critical damage
 * ```
 */
export function diceMaximum(result: RollerRollResult | readonly RollRecord[]): number {
  const records = 'rolls' in result && !Array.isArray(result) ? result.rolls : result
  return (records as readonly RollRecord[]).reduce((sum, record) => {
    const { quantity, sides, arithmetic, numericFaces } = record.parameters
    const high = numericFaces !== undefined ? Math.max(...numericFaces) : sides
    const low = numericFaces !== undefined ? Math.min(...numericFaces) : 1
    return arithmetic === 'subtract' ? sum - quantity * low : sum + quantity * high
  }, 0)
}

/** How large a notation a public surface (a bot, an API) accepts. */
export interface NotationLimits {
  /** Most dice in any one pool. */
  readonly maxDice?: number
  /** Most sides on any die. */
  readonly maxSides?: number
  /** Longest notation string. */
  readonly maxLength?: number
}

/**
 * Why `notation` is over `limits`, in a sentence, or `undefined` when it is
 * within them. Check before `roll()` so one request cannot ask for a million
 * dice. Notation that does not parse is left to `validateNotation`.
 *
 * @example
 * ```ts
 * exceedsLimits('500d6', { maxDice: 100 }) // 'At most 100 dice in a pool.'
 * ```
 */
export function exceedsLimits(notation: string, limits: NotationLimits): string | undefined {
  if (limits.maxLength !== undefined && notation.length > limits.maxLength) {
    return `Keep it under ${String(limits.maxLength)} characters.`
  }
  const pools = ((): ReturnType<typeof notationToOptions> => {
    try {
      return notationToOptions(notation)
    } catch {
      return []
    }
  })()
  for (const pool of pools) {
    const quantity = pool.quantity ?? 1
    if (limits.maxDice !== undefined && quantity > limits.maxDice) {
      return `At most ${String(limits.maxDice)} dice in a pool.`
    }
    if (
      limits.maxSides !== undefined &&
      typeof pool.sides === 'number' &&
      pool.sides > limits.maxSides
    ) {
      return `At most ${String(limits.maxSides)} sides on a die.`
    }
  }
  return undefined
}
