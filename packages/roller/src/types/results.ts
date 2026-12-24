import type { DiceNotation, ModifierOptions } from '../notation/types'
import type { RollArgument } from './core'
import type { ExplosionChain } from './modifiers'

/**
 * A die expression's parameters as a plain object: its dice, how it combines
 * with the others, and its modifiers keyed by name. Output only.
 *
 * @template T - Type for custom dice faces
 */
export interface RollParams<T = string> {
  /** Number of dice */
  quantity: number
  /** How this roll combines with the others: 'add' or 'subtract' */
  arithmetic: 'add' | 'subtract'
  /** Its modifiers in object form, keyed by name (`{ drop: { lowest: 1 }, plus: 3 }`) */
  modifiers: ModifierOptions
  /** Its key among the roll's records: "Roll 1", "Roll 2" and so on */
  key: string
  /** Numeric sides (always resolved to number) */
  sides: number
  /** Custom face values if using non-numeric dice */
  faces?: T[]
  /** Numeric face values for dice with non-standard faces (e.g. Fate: [-1,0,1], zero-bias: [0,1,2,...]) */
  numericFaces?: readonly number[]
  /** Draw without replacement (DD notation) */
  draw?: true
  /** Geometric die: each die rolls again while it shows its maximum, summing every roll */
  geometric?: true
}

/**
 * One step of a roll, recorded as it ran: the dice as first rolled, then one
 * step per modifier in the order it ran, then the arithmetic. With the record's
 * notation and the draws `roll()` returns, the steps say exactly what happened.
 */
export type RollStep =
  | {
      readonly kind: 'rolls'
      /** The modifier, as `parameters.modifiers` names it; absent on the first step */
      readonly modifier?: keyof ModifierOptions
      /** Its notation (`L`, `R{1}`), or the die's on the first step (`4d6`) */
      readonly notation: string
      /** What it did, in words */
      readonly description: string
      /** The dice it left as they were */
      readonly unchanged: readonly number[]
      readonly removed: readonly number[]
      readonly added: readonly number[]
      /** Dice it changed one for one (reroll, replace, unique), paired */
      readonly replacements?: readonly { readonly from: number; readonly to: number }[]
      /** Explosions: each die that triggered and the dice its chain rolled */
      readonly explosions?: readonly ExplosionChain[]
    }
  | {
      readonly kind: 'arithmetic'
      readonly modifier: keyof ModifierOptions
      /** Its notation: `+3`, `*2` */
      readonly notation: string
      readonly description: string
      readonly value: number
    }

/**
 * Complete record of a single roll execution.
 *
 * What was rolled, how it reads, its parameters as a plain object, each
 * step as it ran, and its totals.
 *
 * @template T - Type for custom dice faces
 */
export interface RollRecord<T = string> {
  /** The argument of `roll()` this record came from */
  argument: RollArgument<T>
  /** The die expression as notation, with its modifiers */
  notation: DiceNotation
  /** The die expression in words: the dice, then each modifier */
  description: string[]
  /** The die expression's parameters as a plain object */
  parameters: RollParams<T>
  /** Die results after modifiers */
  rolls: number[]
  /** Original rolls before modifiers */
  initialRolls: number[]
  /** What happened, step by step: the dice as rolled, each modifier, then the arithmetic */
  steps: RollStep[]
  /** Total including arithmetic modifiers */
  appliedTotal: number
  /** Custom face results (for non-numeric dice) */
  customResults?: T[]
  /** Annotation label (e.g., "fire" from [fire]) */
  label?: string
  /** Final total for this roll */
  total: number
}

/**
 * Result from the roll() function.
 *
 * Contains all roll records, individual results, and the combined total.
 *
 * @template T - Type for custom dice faces
 *
 * @example
 * ```ts
 * const result = roll("4d6L")
 * result.total   // => Sum of kept dice
 * result.values  // => Array of individual die values
 * result.rolls   // => Full roll records with history
 * ```
 */
export interface RollerRollResult<T = string> {
  /** Individual roll records */
  rolls: RollRecord<T>[]
  /**
   * Aggregate values — a flat array of individual die results.
   *
   * Numeric pools contribute their actual numbers (`number`); custom-faced
   * pools (`sides: T[]`) contribute their actual face values (`T`).
   */
  values: (number | T)[]
  /** Combined total of all rolls */
  total: number
  /**
   * The face each die landed on, in the order drawn, explosions and rerolls
   * included. `roll(sameNotation, { randomFn: createReplayRandom(draws) })`
   * repeats the roll exactly.
   */
  draws: number[]
  /**
   * For one notation with a repeat (`4d6Lx6`): each evaluation's records and
   * total, in order. Their totals sum to `total`.
   */
  evaluations?: { readonly rolls: RollRecord<T>[]; readonly total: number }[]
}
