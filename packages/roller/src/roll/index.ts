import type { RandomFn, RollArgument, RollConfig, RollerRollResult } from '../types'
import { RollError } from '../errors'
import { MAX_TOTAL_ROLLS, validateTotalRolls } from '../lib/utils/validation'
import { planArgument, validateStringFacesAlone } from './parseArguments'
import { evaluateExpression } from '../notation/lexer/expression'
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
  return die => {
    drawn.count += 1
    if (drawn.count > MAX_TOTAL_ROLLS) {
      throw new RollError(
        `This roll needs more than ${MAX_TOTAL_ROLLS} die rolls, counting explosions and rerolls`
      )
    }
    return randomFn(die)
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

  const plans = rollArgs.map((arg, index) => planArgument(arg, index + 1))
  const parameters = plans.flatMap(plan => plan.params)
  // The dice of every argument, pool and repeat count towards one bound (RDN 9.4).
  validateTotalRolls(parameters.map(parameter => parameter.quantity))
  validateStringFacesAlone(parameters)
  const randomFn = boundedRandom(config?.randomFn ?? Math.random)
  const rolls = parameters.map(parameter => executeRollPipeline(parameter, randomFn))

  // Each argument's records, split into its evaluations, each totalled by its
  // expression or, without one, as the signed sum of its die expressions.
  const cursor = { at: 0 }
  const perArgument = plans.map(plan => {
    const records = rolls.slice(cursor.at, cursor.at + plan.params.length)
    cursor.at += plan.params.length
    const size = records.length / plan.evaluations
    const evaluations = Array.from({ length: plan.evaluations }, (_, i) => {
      const chunk = records.slice(i * size, (i + 1) * size)
      const total =
        plan.expression === undefined
          ? chunk.reduce((acc, r) => acc + r.appliedTotal, 0)
          : evaluateExpression(
              plan.expression,
              chunk.map(r => r.total),
              () => {
                throw new RollError(
                  `"${String(rollArgs[plans.indexOf(plan)])}" divides by a total of 0`
                )
              }
            )
      return { rolls: chunk, total }
    })
    return evaluations
  })
  const total = perArgument.flat().reduce((acc, e) => acc + e.total, 0)

  assertExact(total, 'total', rolls.map(r => r.notation).join(' '))

  // `values` is honest about what was rolled: custom-faced pools contribute their
  // actual face values (T); numeric pools contribute their actual numbers.
  const values = rolls.flatMap<number | T>(r => {
    if (r.customResults) {
      return r.customResults
    }
    return r.rolls
  })

  const [only] = perArgument
  const evaluations =
    perArgument.length === 1 && only !== undefined && only.length > 1 ? only : undefined
  for (const evaluation of evaluations ?? []) {
    assertExact(evaluation.total, 'total', evaluation.rolls.map(r => r.notation).join(' '))
  }

  return {
    rolls,
    values,
    total,
    ...(evaluations !== undefined ? { evaluations } : {})
  }
}
