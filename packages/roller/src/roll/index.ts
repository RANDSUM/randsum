import type { RandomFn, RollArgument, RollConfig, RollerRollResult } from '../types'
import { RollError, ValidationError } from '../errors'
import { MAX_TOTAL_ROLLS, validateTotalRolls } from '../lib/utils/validation'
import { parseArguments } from './parseArguments'
import { assertExact, executeRollPipeline } from './pipeline'

/**
 * Type guard to check if an argument is a RollConfig object.
 * RollConfig has randomFn but not sides/quantity, distinguishing it from RollOptions.
 */
function isRollConfig(arg: unknown): arg is RollConfig {
  return (
    arg !== null &&
    typeof arg === 'object' &&
    'randomFn' in arg &&
    !('sides' in arg) &&
    !('quantity' in arg)
  )
}

/**
 * The roll's random source, counted: past MAX_TOTAL_ROLLS draws in one call to
 * `roll()` it throws, so explosions and rerolls cannot run past the bound of
 * RDN 9.4 either.
 */
function boundedRandom(randomFn: RandomFn): RandomFn {
  const drawn = { count: 0 }
  return () => {
    drawn.count += 1
    if (drawn.count > MAX_TOTAL_ROLLS) {
      throw new RollError(
        `This roll needs more than ${MAX_TOTAL_ROLLS} die rolls, counting explosions and rerolls`
      )
    }
    return randomFn()
  }
}

/**
 * Rolls dice according to RANDSUM notation.
 *
 * Accepts multiple roll arguments and an optional configuration object. Each argument
 * can be a dice notation string, a number (sides), or a roll options object.
 *
 * Throws on invalid input (bad notation, nonsensical options).
 *
 * @typeParam T - Type for custom dice faces. Defaults to `string`.
 *   - For standard numeric dice (notation strings or numbers), `values` contains
 *     the actual numeric roll values (e.g., `[5, 3, 6]`).
 *   - For custom faces (options with `sides: T[]`), `values` contains the actual
 *     face values of type T.
 *
 * @param args - One or more roll arguments (notation strings, numbers, or options objects),
 *               optionally followed by a RollConfig object
 * @returns Roll result containing individual rolls, total, values array, and error (if any)
 *
 * @example Number (1 die, sides = number)
 * ```ts
 * const result = roll(20) // 1d20
 * ```
 *
 * @example Notation string
 * ```ts
 * const result = roll("2d6")
 * result.total // => Sum of 2d6
 * result.values // => [3, 5] - numeric roll values
 * ```
 *
 * @example Options object
 * ```ts
 * const result = roll({ sides: 6, quantity: 4, modifiers: { drop: { lowest: 1 } } }) // same as 4d6L
 * ```
 *
 * @example Percentile die (d%)
 * ```ts
 * const result = roll('d%')  // equivalent to roll('1d100')
 * result.total // => 1-100
 * ```
 *
 * @example Fate/Fudge dice (dF)
 * ```ts
 * const result = roll('4dF')   // 4 standard Fate dice (faces: -1, 0, 1)
 * const wide = roll('4dF.2')   // 4 wide Fate dice (faces: -2, -1, 0, 1, 2)
 * result.total // => -4 to +4
 * ```
 *
 * @example Custom faces
 * ```ts
 * const result = roll({ sides: ['+', '+', ' ', ' ', '-', '-'], quantity: 4 })
 * result.values // => ["+", "-", " ", "+"] - actual face values
 * ```
 *
 * @example With custom RNG
 * ```ts
 * const seeded = createSeededRandom(42)
 * const result = roll("1d20", { randomFn: seeded })
 * ```
 *
 * ## Config object must be last
 *
 * The optional `RollConfig` must be the **last** argument. If placed earlier,
 * it is treated as a roll argument and will fail validation.
 *
 * ```ts
 * roll('1d20', { randomFn: seeded })     // ✅ config is last
 * roll({ randomFn: seeded }, '1d20')     // ❌ config treated as roll arg → error
 * ```
 *
 * @example Multiple rolls
 * ```ts
 * const result = roll("1d6+3", "3d6")
 * // Returns combined total of both rolls
 * ```
 *
 * @example Error handling
 * ```ts
 * try {
 *   const result = roll("invalid notation")
 * } catch (e) {
 *   e.message // => "Invalid dice notation: ..."
 * }
 * ```
 */
export function roll<T = string>(...args: RollArgument<T>[]): RollerRollResult<T>
export function roll<T = string>(...args: [...RollArgument<T>[], RollConfig]): RollerRollResult<T>
export function roll<T = string>(
  ...args: RollArgument<T>[] | [...RollArgument<T>[], RollConfig]
): RollerRollResult<T> {
  const lastArg = args[args.length - 1]
  const hasConfig = lastArg !== undefined && isRollConfig(lastArg)
  const config: RollConfig | undefined = hasConfig ? lastArg : undefined

  const rollArgs = (hasConfig ? args.slice(0, -1) : args) as RollArgument<T>[]

  const parameters = rollArgs.flatMap((arg, index) => parseArguments(arg, index + 1))
  // The dice of every argument, pool and repeat count towards one bound (RDN 9.4).
  validateTotalRolls(parameters.map(parameter => parameter.quantity))
  const randomFn = boundedRandom(config?.randomFn ?? Math.random)
  const rolls = parameters.map(parameter => executeRollPipeline(parameter, randomFn))

  // A custom-faced pool (string faces, e.g. d{H,T}) has no numeric contribution.
  // Summing it alongside numeric pools would silently produce a total that is
  // indistinguishable from a genuine zero, so reject the mix outright.
  const hasStringFaces =
    rolls.length > 1 &&
    rolls.some(
      r =>
        r.customResults !== undefined &&
        r.parameters.faces !== undefined &&
        r.parameters.numericFaces === undefined
    )
  if (hasStringFaces) {
    throw new ValidationError(
      'Cannot combine custom-faced dice (non-numeric faces) with other pools in a single roll — the result has no meaningful total. Roll them separately.'
    )
  }

  const total = rolls.reduce((acc, cur) => {
    const factor = cur.parameters.arithmetic === 'subtract' ? -1 : 1
    return acc + cur.total * factor
  }, 0)

  assertExact(total, 'total', rolls.map(r => r.notation).join(' '))

  // `values` is honest about what was rolled: custom-faced pools contribute their
  // actual face values (T); numeric pools contribute their actual numbers.
  const values = rolls.flatMap<number | T>(r => {
    if (r.customResults) {
      return r.customResults
    }
    return r.rolls
  })

  return {
    rolls,
    values,
    total
  }
}
