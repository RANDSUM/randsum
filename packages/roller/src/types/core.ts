import type { DiceNotation, RollOptions } from '../notation/types'

/**
 * RollOptions with required numeric fields.
 * Used internally when sides must be numeric and quantity is known.
 */
export interface RequiredNumericRollParameters {
  quantity: number
  sides: number
}

/**
 * String literal type for percentile dice (d%).
 * Equivalent to rolling 1d100.
 */
export type PercentileDie = 'd%' | 'D%' | `${number}${'d' | 'D'}%`

/**
 * Fate/Fudge dice notation variants.
 *
 * - `dF` / `dF.1` — standard Fudge die: faces [-1, 0, 1]
 * - `dF.2` — extended Fudge die: faces [-2, -1, 0, 1, 2]
 *
 * Case-insensitive (dF and DF are equivalent).
 */
type FateDieLiteral =
  'dF' | 'DF' | 'df' | 'Df' | 'dF.1' | 'DF.1' | 'df.1' | 'Df.1' | 'dF.2' | 'DF.2' | 'df.2' | 'Df.2'

/**
 * Fate/Fudge dice notation with optional quantity prefix.
 * Matches patterns like `dF`, `4dF`, `dF.1`, `4dF.2`, etc.
 */
export type FateDieNotation = FateDieLiteral | `${number}${FateDieLiteral}`

/**
 * Zero-bias dice notation.
 * `zN` rolls a dN with faces 0 to N-1 instead of 1 to N.
 * Supports optional quantity prefix: `4z6` = four zero-biased d6s.
 *
 * Case-insensitive (z6 and Z6 are equivalent).
 */
export type ZeroBiasNotation = `${number | ''}${'z' | 'Z'}${number}`

/**
 * Custom faces dice notation.
 * `d{2,3,5,7}` rolls a die with explicit numeric face values [2,3,5,7].
 * `d{fire,ice,lightning}` rolls a die with string face values.
 * Mixed faces like `d{1,fire,3}` are treated as all strings.
 * Supports optional quantity prefix: `3d{1,1,2,2,3,3}`.
 * Numeric faces can include 0 and negative numbers: `d{-1,0,1}`.
 *
 * Case-insensitive on the `d`.
 */
export type CustomFacesNotation = `${'d' | 'D'}{${string}}` | `${number}${'d' | 'D'}{${string}}`

/**
 * Draw die notation — sampling without replacement.
 * `DD6` draws from a d6 pool (faces 1-6, no repeats until exhausted).
 * Supports quantity prefix: `3DD6` draws 3 unique values.
 *
 * Case-insensitive: DD, dd, Dd, dD all work.
 */
export type DrawDieNotation =
  `${'dd' | 'DD' | 'Dd' | 'dD'}${number}` | `${number}${'dd' | 'DD' | 'Dd' | 'dD'}${number}`

/**
 * Geometric die notation: roll dN again while it shows N, summing every roll.
 * `g6` rolls a d6, and again on each 6; the result is the sum of the rolls.
 * Supports quantity prefix: `3g6` performs 3 independent geometric rolls.
 *
 * Case-insensitive: g6 and G6 are equivalent.
 */
export type GeometricDieNotation = `${'g' | 'G'}${number}` | `${number}${'g' | 'G'}${number}`

/**
 * Valid input types for the roll() function.
 *
 * @template T - Type for custom dice faces
 *
 * @example
 * ```ts
 * roll(20)              // number - d20
 * roll("4d6L")          // notation string
 * roll({ sides: 6, quantity: 4 })  // options object
 * roll("d%")            // percentile (1d100)
 * roll("4dF")           // four Fate/Fudge dice
 * roll("z6")            // zero-bias d6 (0-5)
 * roll("d{2,3,5,7}")    // custom faces
 * roll("DD6")           // draw die (no replacement)
 * ```
 */
/**
 * Notation that opens with a parenthesis, a pool group or a number before an
 * operator, or with a die before a parenthesis or group (RDN 8.7, 8.10):
 * `(1d8+4)*2`, `{1d20,1d20}kl+5`, `2*1d6`, `3+1d6`, `2d8-(1d4)`.
 * `validateNotation` or `roll()` decides whether the rest is valid.
 */
export type ExpressionNotation =
  | `${'' | '+' | '-'}(${string}`
  | `${'' | '+' | '-'}{${string}`
  | `${number}${'*' | '+' | '-' | '%' | '//'}${string}`
  | `${number | ''}${'d' | 'D'}${number}${'+' | '-' | '*' | '%' | '//'}${'(' | '{'}${string}`

export type RollArgument<T = string> =
  | RollOptions<T>
  | DiceNotation
  | ExpressionNotation
  | FateDieNotation
  | PercentileDie
  | ZeroBiasNotation
  | CustomFacesNotation
  | DrawDieNotation
  | GeometricDieNotation
  | number

/**
 * The die a draw is for, which the roller passes to its random source: `sides`,
 * and on a Fate or zero-bias die its faces in order. The draw picks the face at
 * `Math.floor(fraction * sides)`, so a source that replays known values (a
 * conformance adapter, a recorded roll) can map each value to its fraction.
 * A source that ignores it, such as `Math.random`, is unaffected.
 */
export interface RandomDie {
  readonly sides: number
  readonly faces?: readonly number[]
}

/** A source of random numbers in [0, 1). The roller passes the die it draws for. */
export type RandomFn = (die?: RandomDie) => number

/**
 * Configuration options for roll execution.
 */
export interface RollConfig {
  /**
   * Custom random function (default: Math.random). Every call must return a
   * number in [0, 1), as Math.random does. The roller does not check: a value
   * outside that range yields faces the die does not have (a d6 showing 31).
   */
  randomFn?: RandomFn
}
