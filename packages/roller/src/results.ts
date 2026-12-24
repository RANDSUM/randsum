// The ./results subpath: plain readings of a roll that apps otherwise dig out
// of records by hand, and the size limits a public surface puts on notation.
import { notationToOptions } from './notation/parse/notationToOptions'
import { RollError } from './errors'
import type { RandomFn } from './types/core'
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
 * The faces shown by the dice that count, for a die with words on it
 * (`2d{fire,ice}`), or `undefined` when the record's total is worth showing: the
 * dice are numbers, or a modifier counts them (`4d{fire,ice}S{2}`). A sum of
 * words means nothing, so show these in place of `record.total`.
 *
 * @example
 * ```ts
 * const [pool] = roll('2d{fire,ice}').rolls
 * wordFaces(pool) // ['ice', 'fire']
 * ```
 */
export function wordFaces<T>(record: RollRecord<T>): string[] | undefined {
  const { faces, numericFaces, modifiers } = record.parameters
  if (faces === undefined || numericFaces !== undefined) return undefined
  if (modifiers.count !== undefined) return undefined
  return record.rolls.map(value => String(faces[value - 1] ?? value))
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
  /** Most dice in the whole roll: every pool, times its repeats. */
  readonly maxTotalDice?: number
  /** Most pools, counting each repeat (`x6` makes six). */
  readonly maxPools?: number
  /** Most sides on any die. */
  readonly maxSides?: number
  /** Longest notation string. */
  readonly maxLength?: number
}

/**
 * Why `notation` is over `limits`, in a sentence, or `undefined` when it is
 * within them. Check before `roll()`. It reads what the notation asks
 * for, not the dice explosions and rerolls add: cap those with `cappedRandom`.
 * Notation that does not parse is left to `validateNotation`.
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
  if (limits.maxPools !== undefined && pools.length > limits.maxPools) {
    return `At most ${String(limits.maxPools)} pools in a roll, counting repeats.`
  }
  const totalDice = pools.reduce((sum, pool) => sum + (pool.quantity ?? 1), 0)
  if (limits.maxTotalDice !== undefined && totalDice > limits.maxTotalDice) {
    return `At most ${String(limits.maxTotalDice)} dice in a roll, counting repeats.`
  }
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

/**
 * A random source for `roll()` that throws a `RollError` after `maxDraws`
 * draws, so exploding and rerolled dice cannot run away. Make a new one for
 * each roll.
 *
 * @example
 * ```ts
 * roll('4d6!', { randomFn: cappedRandom(10_000) })
 * ```
 */
export function cappedRandom(maxDraws: number, randomFn: RandomFn = Math.random): RandomFn {
  const drawn = { count: 0 }
  return die => {
    drawn.count += 1
    if (drawn.count > maxDraws) {
      throw new RollError(`This roll needs more than ${String(maxDraws)} random draws.`)
    }
    return randomFn(die)
  }
}
