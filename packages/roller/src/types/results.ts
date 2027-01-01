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
      /** The pool after this step, in order */
      readonly pool: readonly number[]
      /**
       * For each die of `pool`, its position in the previous step's pool, or
       * null for a die this step added. A position missing here is a die this
       * step removed; a die whose value differs from the one at its position
       * is a die this step changed.
       */
      readonly origins: readonly (number | null)[]
      /** On a step that sets the total (Count, Subtract Failures, a margin): the total it left */
      readonly total?: number
    }
  | {
      readonly kind: 'arithmetic'
      readonly modifier: keyof ModifierOptions
      /** Its notation: `+3`, `*2` */
      readonly notation: string
      readonly description: string
      readonly value: number
    }

/** An operator of a roll's arithmetic. */
export type RollOperator = '+' | '-' | '*' | '/' | '//' | '%'

/** A value that is not an integer, within a rounding function's argument (RDN 5.4): in lowest terms. */
export interface RollFraction {
  readonly numerator: number
  readonly denominator: number
}

/**
 * A roll's expression as it ran: each node of the notation's tree with the
 * value it produced, so the records show how the dice reached the total.
 * Every node has its notation as written and its value.
 */
export type RollExpression = (
  | {
      /** A die expression: its record is the one whose `parameters.key` is `key` */
      readonly kind: 'dice'
      readonly key: string
    }
  | { readonly kind: 'number' }
  | {
      readonly kind: 'negate'
      readonly operand: RollExpression
    }
  | {
      /** Parentheses, written to group arithmetic */
      readonly kind: 'parenthesis'
      readonly operand: RollExpression
    }
  | {
      readonly kind: 'operation'
      readonly operator: RollOperator
      readonly left: RollExpression
      readonly right: RollExpression
    }
  | {
      /** `floor(…)`, `ceil(…)`, `round(…)` or `abs(…)`: its value is an integer */
      readonly kind: 'function'
      readonly name: 'floor' | 'ceil' | 'round' | 'abs'
      readonly operand: RollExpression
    }
  | {
      /**
       * A pool group: the members' values form its pool, as `initial`; each of
       * its modifiers is a step over that pool. A member a step removed does
       * not count towards the value.
       */
      readonly kind: 'group'
      readonly members: readonly RollExpression[]
      readonly initial: readonly number[]
      readonly steps: readonly (RollStep & { readonly kind: 'rolls' })[]
    }
) & {
  /** Its notation as written: `(1d8+4)*2`, `1d8+4`, `4` */
  readonly notation: string
  /** What it does, in words: `Multiply by 2`; absent on a die expression and a number */
  readonly description?: string
  /**
   * The value it produced; null only for a die expression with string faces. Within
   * the argument of floor, ceil or round (where `/` divides exactly) it can be a fraction.
   */
  readonly value: number | RollFraction | null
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
  /**
   * Its total with its sign applied (negative when `parameters.arithmetic` is
   * `'subtract'`), or null for dice with string faces, which have no total
   * (RDN Section 4.2)
   */
  appliedTotal: number | null
  /** Custom face results (for non-numeric dice) */
  customResults?: T[]
  /** Annotation label (e.g., "fire" from [fire]) */
  label?: string
  /**
   * This die expression's total, its own arithmetic included, or null for dice
   * with string faces, which have no total (RDN Section 4.2)
   */
  total: number | null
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
  /**
   * One record per die expression, in notation order. Each holds its own dice
   * and the arithmetic written on it alone, and `parameters.arithmetic` gives
   * its sign. For a plain signed sum (`1d8-1d4+2`) the records' `appliedTotal`s
   * add up to `total`; arithmetic between die expressions (`1d6*1d6`,
   * `(1d8+4)*2`, a pool group) is not in `rolls`, only in `expressions`, which
   * is the complete record of how the total was reached.
   */
  rolls: RollRecord<T>[]
  /**
   * Aggregate values — a flat array of individual die results.
   *
   * Numeric pools contribute their actual numbers (`number`); custom-faced
   * pools (`sides: T[]`) contribute their actual face values (`T`).
   */
  values: (number | T)[]
  /**
   * Combined total of all rolls, or null when the dice have string faces
   * (`2d{hit,miss}`): string faces have no sum, so they report no total
   * (RDN Section 4.2). Read the faces from `values`.
   */
  total: number | null
  /**
   * The face each die landed on, in the order drawn, explosions and rerolls
   * included. `roll(sameNotation, { randomFn: createReplayRandom(draws) })`
   * repeats the roll exactly.
   */
  draws: number[]
  /**
   * How the total was reached: each argument's expression as it ran, in order
   * (one per evaluation of a repeated notation). A die expression in it names
   * its record in `rolls` by key; a repeat's later evaluations have keys of
   * their own (`Roll 1 (2)`).
   */
  expressions: RollExpression[]
  /**
   * For one notation with a repeat (`4d6Lx6`): each evaluation's records,
   * expression and total, in order. Their totals sum to `total`.
   */
  evaluations?: {
    readonly rolls: RollRecord<T>[]
    readonly expression: RollExpression
    readonly total: number | null
  }[]
}
