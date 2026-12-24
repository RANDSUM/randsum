import type { DiceNotation, RollOptions } from '../notation/types'
import type { RollArgument } from './core'
import type { NumericRollBonus } from './modifiers'

/**
 * Fully resolved parameters for a single roll.
 *
 * Contains all information needed to execute and describe the roll.
 *
 * @template T - Type for custom dice faces
 */
export interface RollParams<T = string> extends Required<Omit<RollOptions<T>, 'sides' | 'label'>> {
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
  /** Original input argument */
  argument: RollArgument<T>
  /** Human-readable description of the roll */
  description: string[]
  /** Dice notation string */
  notation: DiceNotation
  /** Annotation label (e.g., "fire" from [fire]) */
  label?: string
}

/**
 * Complete record of a single roll execution.
 *
 * Contains the input parameters, raw rolls, modifier history,
 * and final computed results.
 *
 * @template T - Type for custom dice faces
 */
export interface RollRecord<T = string> {
  /** Original input argument */
  argument: RollParams<T>['argument']
  /** Dice notation string */
  notation: RollParams<T>['notation']
  /** Human-readable description */
  description: RollParams<T>['description']
  /** Full roll parameters */
  parameters: RollParams<T>
  /** Die results after modifiers */
  rolls: number[]
  /** Original rolls before modifiers */
  initialRolls: number[]
  /** Logs from each modifier application */
  modifierLogs: NumericRollBonus['logs']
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
   * For one notation with a repeat (`4d6Lx6`): each evaluation's records and
   * total, in order. Their totals sum to `total`.
   */
  evaluations?: { readonly rolls: RollRecord<T>[]; readonly total: number }[]
}
