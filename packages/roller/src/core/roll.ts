// roll(): notation and numbers, run on the RDN core.
import { RollError, ValidationError } from '../errors'
import { MAX_TOTAL_ROLLS, validateTotalRolls } from '../lib/utils/validation'
import type {
  RandomFn,
  RollArgument,
  RollConfig,
  RollExpression,
  RollRecord,
  RollerRollResult
} from '../types'
import type { RandomDie } from '../types/core'
import type { DiceNode, Notation } from './ast'
import { type DiceOutcome, type Evaluation, evaluate } from './evaluate'
import { type PoolLayout, layout, subtracted } from './layout'
import { parse } from './parser'
import { expressionOf, recordOf } from './records'
import type { DiceSource } from './roller'

function isRollConfig(arg: unknown): arg is RollConfig {
  return arg !== null && typeof arg === 'object' && 'randomFn' in arg
}

/**
 * The dice source a `RandomFn` makes: the face at `floor(fraction * sides)`.
 * A Fate, Zero-Bias or Coin draw names its faces, so a source that replays
 * known values can map each to its fraction. Every call of `roll()` shares one
 * count of draws, the bound of RDN 9.4.
 */
function sourceOf(randomFn: RandomFn, draws: number[]): DiceSource {
  const drawn = { count: 0 }
  // What the RandomFn is told about each die, made once per die rather than per draw
  // (a pool draws from one die again and again, so the last one is kept)
  const last: { die?: object; ask?: { readonly die: RandomDie; readonly listed?: number[] } } = {}
  return die => {
    drawn.count += 1
    if (drawn.count > MAX_TOTAL_ROLLS) {
      throw new RollError(
        `This roll needs more than ${MAX_TOTAL_ROLLS} die rolls, counting explosions and rerolls`
      )
    }
    const known = last.die === die ? last.ask : undefined
    const ask =
      known ??
      ((): { readonly die: RandomDie; readonly listed?: number[] } => {
        const listed = die.alias === undefined ? undefined : (die.faces ?? []).map(Number)
        const made =
          listed === undefined
            ? { die: Object.freeze({ sides: die.sides }) }
            : { die: Object.freeze({ sides: die.sides, faces: listed }), listed }
        last.die = die
        last.ask = made
        return made
      })()
    const position = Math.floor(randomFn(ask.die) * die.sides) + 1
    // What createReplayRandom takes back: the face a named die shows, else its position.
    draws.push(ask.listed === undefined ? position : (ask.listed[position - 1] ?? position))
    return position
  }
}

/** What one argument rolls: its die expressions as records, or its expression. */
interface Plan<T> {
  readonly argument: RollArgument<T>
  readonly notation: Notation
  /** Records with the arithmetic on them, or undefined when the expression totals the dice. */
  readonly pools: readonly PoolLayout[] | undefined
  readonly dice: readonly DiceNode[]
}

function diceNodes(notation: Notation): DiceNode[] {
  const found: DiceNode[] = []
  const walk = (e: Notation['expression']): void => {
    switch (e.type) {
      case 'dice':
        found.push(e)
        return
      case 'unary':
        walk(e.operand)
        return
      case 'function':
        walk(e.argument)
        return
      case 'paren':
        walk(e.inner)
        return
      case 'binary':
        walk(e.left)
        walk(e.right)
        return
      case 'group':
        for (const member of e.members) walk(member)
        return
      default:
        return
    }
  }
  walk(notation.expression)
  return found
}

function notationPlan<T>(argument: RollArgument<T> & string): Plan<T> {
  const notation = parse(argument)
  return { argument, notation, pools: layout(notation.expression), dice: diceNodes(notation) }
}

/** A number is that many sides on one die (`roll(20)` is `1d20`). */
function planOf<T>(argument: RollArgument<T>): Plan<T> {
  if (typeof argument === 'string') return notationPlan(argument)
  if (typeof argument !== 'number' || !Number.isSafeInteger(argument) || argument < 1) {
    throw new ValidationError(
      `roll() takes dice notation or a whole number of sides, not ${String(argument)}`,
      { value: argument }
    )
  }
  return { ...notationPlan(`1d${argument}`), argument }
}

function outcomeOf(evaluation: Evaluation, node: DiceNode): DiceOutcome {
  const outcome = evaluation.dice.find(d => d.node === node)
  if (outcome === undefined) throw new RollError('A die expression was not rolled')
  return outcome
}

function hasStringFaces(node: DiceNode): boolean {
  return node.core.type === 'faces' && node.core.faces.some(face => typeof face === 'string')
}

/** One argument's records and totals, one entry per evaluation. */
function rollPlan<T>(
  plan: Plan<T>,
  position: number,
  source: DiceSource
): { rolls: RollRecord<T>[]; expression: RollExpression; total: number | null }[] {
  return evaluate(plan.notation, source).map((evaluation, count) => {
    const minus = plan.pools === undefined ? subtracted(plan.notation.expression) : new Set()
    const pools: readonly PoolLayout[] =
      plan.pools ?? plan.dice.map(node => ({ node, subtract: minus.has(node), arithmetic: [] }))
    const rolls = pools.map((pool, index) =>
      recordOf<T>(
        outcomeOf(evaluation, pool.node),
        pool.arithmetic,
        pool.subtract,
        plan.argument,
        position,
        index,
        count
      )
    )
    const keys = new Map(
      pools.map((pool, index) => [pool.node, rolls[index]?.parameters.key ?? ''])
    )
    const expression = expressionOf(
      evaluation.tree,
      plan.notation.source,
      node => keys.get(node) ?? ''
    )
    // Null for string faces, which have no total (Section 4.2)
    return { rolls, expression, total: evaluation.total }
  })
}

/** A value the roller can report exactly. */
function assertExact(value: number, notation: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RollError(
      `The total of "${notation}" is too large to represent exactly (beyond ${Number.MAX_SAFE_INTEGER})`
    )
  }
}

/**
 * Rolls dice according to RANDSUM notation.
 *
 * Accepts multiple roll arguments and an optional configuration object. Each argument
 * is a dice notation string or a number (the sides of one die).
 *
 * Throws on invalid input.
 *
 * @typeParam T - Type for custom dice faces. Defaults to `string`.
 *   - For standard numeric dice (notation strings or numbers), `values` contains
 *     the actual numeric roll values (e.g., `[5, 3, 6]`).
 *   - For custom faces (`3d{fire,ice}`), `values` contains the faces themselves.
 *
 * @param args - One or more roll arguments (notation strings or numbers),
 *               optionally followed by a RollConfig object
 * @returns The roll's records, values, total (null for string faces), draws and expressions
 * @throws NotationParseError for invalid notation, ValidationError for no
 *   argument or an argument that is neither notation nor a whole number of
 *   sides, RollError for a failure only rolling shows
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
 * const result = roll('4d{hit,miss,miss}')
 * result.values // => ["hit", "miss", "miss", "hit"] - the faces themselves
 * result.total  // => null - string faces have no total (RDN 4.2)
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
 * it is treated as a roll argument and fails.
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
 *   e // => NotationParseError
 *   e.message // => 'Invalid notation "invalid notation": Unexpected "i" at position 0'
 * }
 * ```
 */
export function roll<T = string>(
  ...args: [RollArgument<T>, ...RollArgument<T>[]]
): RollerRollResult<T>
export function roll<T = string>(
  ...args: [RollArgument<T>, ...RollArgument<T>[], RollConfig]
): RollerRollResult<T>
export function roll<T = string>(
  ...args: RollArgument<T>[] | [...RollArgument<T>[], RollConfig]
): RollerRollResult<T> {
  const lastArg = args[args.length - 1]
  const config = lastArg !== undefined && isRollConfig(lastArg) ? lastArg : undefined
  const rollArgs = (config === undefined ? args : args.slice(0, -1)) as RollArgument<T>[]
  if (rollArgs.length === 0) {
    throw new ValidationError(
      'roll() needs at least one argument: dice notation or a number of sides'
    )
  }

  const plans = rollArgs.map(arg => planOf<T>(arg))
  // The dice of every argument and repeat count towards one bound (RDN 9.4).
  validateTotalRolls(
    plans.flatMap(plan => plan.dice.map(node => node.core.quantity * plan.notation.repeat))
  )
  // String faces have no total, so nothing may combine with them (RDN 4.2).
  if (plans.length > 1 && plans.some(plan => plan.dice.some(hasStringFaces))) {
    throw new ValidationError(
      'Cannot combine custom-faced dice (non-numeric faces) with other pools in a single roll — the result has no meaningful total. Roll them separately.'
    )
  }

  const draws: number[] = []
  const source = sourceOf(config?.randomFn ?? Math.random, draws)
  const perArgument = plans.map((plan, index) => rollPlan(plan, index + 1, source))
  const rolls = perArgument.flatMap(evaluations => evaluations.flatMap(e => e.rolls))
  // String faces have no total (Section 4.2), and nothing may combine with them,
  // so one evaluation without a total leaves the roll without one.
  const totals = perArgument.flat().map(e => e.total)
  const total = totals.some(t => t === null)
    ? null
    : totals.reduce<number>((sum, t) => sum + (t ?? 0), 0)
  if (total !== null) assertExact(total, rolls.map(r => r.notation).join(' '))

  // concat, not flatMap: it copies a large pool's dice in one go
  const values = ([] as (number | T)[]).concat(...rolls.map(r => r.customResults ?? r.rolls))
  const [only] = perArgument
  const evaluations =
    perArgument.length === 1 && only !== undefined && only.length > 1 ? only : undefined
  const expressions = perArgument.flatMap(evaluations => evaluations.map(e => e.expression))
  return {
    rolls,
    values,
    total,
    draws,
    expressions,
    ...(evaluations !== undefined ? { evaluations } : {})
  }
}
