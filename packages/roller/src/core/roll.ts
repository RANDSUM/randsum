// roll(): notation, numbers and options objects, run on the RDN core.
import { ModifierError, NotationParseError, RollError, ValidationError } from '../errors'
import { validateRollOptions } from '../lib/optionsValidation'
import { MAX_TOTAL_ROLLS, validateTotalRolls } from '../lib/utils/validation'
import { optionsToDescription } from '../notation/transformers/optionsToDescription'
import { formatNotation } from '../notation/transformers/optionsToNotation'
import { modifiersToNotation } from '../notation/transformers/modifiersToStrings'
import { optionsToSidesFaces } from '../notation/transformers/optionsToSidesFaces'
import type { ModifierOptions, RollOptions } from '../notation/types'
import type {
  RandomFn,
  RollArgument,
  RollConfig,
  RollParams,
  RollRecord,
  RollerRollResult
} from '../types'
import type { DiceNode, DieCore, Modifier, ModifierKind, Notation } from './ast'
import { checkDiceNode } from './check'
import { moduleOfOption } from './modifiers'
import { type DiceOutcome, type Evaluation, evaluate } from './evaluate'
import { type ArithmeticStep, type PoolLayout, layout, subtracted } from './layout'
import { parse } from './parser'
import { paramsOf, recordOf } from './records'
import type { DiceSource } from './roller'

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
 * The dice source a `RandomFn` makes: the face at `floor(fraction * sides)`.
 * A Fate, Zero-Bias or Coin draw names its faces, so a source that replays
 * known values can map each to its fraction. Every call of `roll()` shares one
 * count of draws, the bound of RDN 9.4.
 */
function sourceOf(randomFn: RandomFn): DiceSource {
  const drawn = { count: 0 }
  return die => {
    drawn.count += 1
    if (drawn.count > MAX_TOTAL_ROLLS) {
      throw new RollError(
        `This roll needs more than ${MAX_TOTAL_ROLLS} die rolls, counting explosions and rerolls`
      )
    }
    const listed = die.alias === undefined ? undefined : (die.faces ?? []).map(Number)
    const fraction = randomFn(
      listed === undefined ? { sides: die.sides } : { sides: die.sides, faces: listed }
    )
    return Math.floor(fraction * die.sides) + 1
  }
}

const TOTAL_KEYS: ReadonlySet<string> = new Set([
  'count',
  'subtractFailures',
  'deductFailures',
  'marginBelow'
])

/** What one argument rolls: its die expressions as records, or its expression. */
interface Plan<T> {
  readonly argument: RollArgument<T>
  readonly notation: Notation
  /** Records with the arithmetic on them, or undefined when the expression totals the dice. */
  readonly pools: readonly PoolLayout[] | undefined
  readonly dice: readonly DiceNode[]
  /** An options object's own parameters and faces. */
  readonly options?: { readonly params: RollParams<T>; readonly faces?: readonly T[] }
}

function diceNodes(notation: Notation): DiceNode[] {
  const found: DiceNode[] = []
  const walk = (e: Notation['expression']): void => {
    switch (e.type) {
      case 'dice':
        found.push(e)
        return
      case 'unary':
      case 'multiplyTotal':
        walk(e.operand)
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

/**
 * An options object runs as the notation of its die and modifiers, its
 * arithmetic after them in key order. Its record keeps the object's own
 * parameters.
 */
function optionsPlan<T>(argument: RollOptions<T> | number, position: number): Plan<T> {
  const options: RollOptions<T> =
    typeof argument === 'number' ? { quantity: 1, sides: argument } : argument
  validateRollOptions(options)
  const { sides, faces } = optionsToSidesFaces(options)
  const quantity = options.quantity ?? 1
  const modifiers = options.modifiers ?? {}
  const keys = Object.keys(modifiers) as (keyof ModifierOptions)[]
  // String faces have no order or total, so they take no modifiers (RDN 4.2).
  const word = faces?.find(face => typeof face !== 'number')
  if (word !== undefined && keys.length > 0) {
    throw new ModifierError(
      keys[0] ?? 'modifiers',
      'A die with string faces takes no modifiers (Section 4.2)',
      {
        path: 'modifiers'
      }
    )
  }
  // A word die's positions have no total to subtract or combine (RDN 4.2).
  if (word !== undefined && options.arithmetic === 'subtract') {
    throw new ValidationError('A die with string faces has no total to subtract', {
      path: 'arithmetic'
    })
  }
  const written: Modifier[] = []
  const arithmetic: ArithmeticStep[] = []
  keys.forEach((key, i) => {
    const value = modifiers[key]
    if (value === undefined) return
    const module = moduleOfOption(key)
    if (module === undefined) {
      // A total-phase modifier after arithmetic would run before it.
      const later = keys.slice(i + 1).find(k => TOTAL_KEYS.has(k))
      if (later !== undefined) {
        throw new ModifierError(key, `"${key}" comes before ${later}, which would replace it`, {
          path: `modifiers.${key}`
        })
      }
      if ((key === 'integerDivide' || key === 'modulo') && value === 0) {
        throw new ModifierError(key, `${key} by 0 has no result (Section 9.5)`, {
          path: `modifiers.${key}`,
          value
        })
      }
      arithmetic.push({ option: key as ArithmeticStep['option'], value: value as number })
      return
    }
    // Keep holds at least one die (Section 6.7.1).
    if (key === 'keep' && Object.values(value).some(count => count === 0)) {
      throw new ModifierError(key, 'Keep holds at least one die', { path: `modifiers.${key}` })
    }
    const text = modifiersToNotation({ [key]: value }) || key
    for (const kind of module.fromOptions(key, value)) {
      checkCounts(key, kind)
      written.push({ ...kind, span: { start: 0, end: 0 }, text } as Modifier)
    }
  })
  const core: DieCore = { type: 'numbered', quantity, sides, draw: false }
  const source = `${quantity}d${sides}`
  checkOptions(source, core, written, keys)
  const node: DiceNode = {
    type: 'dice',
    core,
    modifiers: written,
    span: { start: 0, end: source.length }
  }
  const notation: Notation = { source, expression: node, repeat: 1 }
  const params: RollParams<T> = {
    ...options,
    sides,
    ...(faces !== undefined ? { faces } : {}),
    key: options.key ?? `Roll ${position}`,
    modifiers,
    quantity,
    arithmetic: options.arithmetic ?? 'add',
    argument: argument as RollArgument<T>,
    ...(options.label !== undefined ? { label: options.label } : {}),
    notation: formatNotation(options),
    description: optionsToDescription(options)
  } as RollParams<T>
  return {
    argument: argument as RollArgument<T>,
    notation,
    pools: [{ node, subtract: options.arithmetic === 'subtract', arithmetic }],
    dice: [node],
    options: { params, ...(faces !== undefined ? { faces } : {}) }
  }
}

/**
 * The counts notation can only write as whole numbers (Sections 6.5 to 6.7):
 * an options object's must be whole too, and at least what notation allows.
 */
function checkCounts(key: string, kind: ModifierKind): void {
  const counts: readonly { readonly value: number | undefined; readonly least: number }[] =
    kind.type === 'explodeLimit'
      ? [{ value: kind.limit, least: 1 }]
      : kind.type === 'reroll'
        ? [{ value: kind.limit, least: 1 }]
        : kind.type === 'compound' || kind.type === 'penetrate'
          ? [{ value: kind.depth, least: 0 }]
          : kind.type === 'drop' || kind.type === 'keep' || kind.type === 'keepMiddle'
            ? [{ value: kind.count, least: 0 }]
            : kind.type === 'explodeSequence' && Array.isArray(kind.sizes)
              ? kind.sizes.map(value => ({ value, least: 1 }))
              : []
  const bad = counts.find(
    ({ value, least }) => value !== undefined && (!Number.isInteger(value) || value < least)
  )
  if (bad !== undefined) {
    throw new ModifierError(
      key,
      `${key} takes a whole number of at least ${bad.least}, not ${String(bad.value)}`,
      { path: `modifiers.${key}`, value: bad.value }
    )
  }
}

/** Checks an options object's modifiers; what the rules reject is a modifier error of the object. */
function checkOptions(
  source: string,
  core: DieCore,
  modifiers: readonly Modifier[],
  keys: readonly string[]
): void {
  try {
    checkDiceNode(source, core, modifiers)
  } catch (error) {
    if (!(error instanceof NotationParseError)) throw error
    const reason = error.message.replace(/^Invalid notation "[^"]*": /, '')
    throw new ModifierError(keys.join(', ') || 'options', reason, { value: source })
  }
}

function planOf<T>(argument: RollArgument<T>, position: number): Plan<T> {
  if (typeof argument === 'string') return notationPlan(argument)
  return optionsPlan(argument as RollOptions<T> | number, position)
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
): { rolls: RollRecord<T>[]; total: number }[] {
  return evaluate(plan.notation, source).map(evaluation => {
    if (plan.options !== undefined) {
      const [pool] = plan.pools ?? []
      const node = plan.dice[0]
      if (pool === undefined || node === undefined)
        throw new RollError('An options object rolls no dice')
      const record = recordOf(
        plan.options.params,
        outcomeOf(evaluation, node),
        pool.arithmetic,
        plan.options.faces
      )
      return { rolls: [record], total: record.appliedTotal }
    }
    const minus = plan.pools === undefined ? subtracted(plan.notation.expression) : new Set()
    const pools: readonly PoolLayout[] =
      plan.pools ?? plan.dice.map(node => ({ node, subtract: minus.has(node), arithmetic: [] }))
    const rolls = pools.map((pool, index) =>
      recordOf(
        paramsOf<T>(pool.node, pool.arithmetic, pool.subtract, plan.argument, position, index),
        outcomeOf(evaluation, pool.node),
        pool.arithmetic
      )
    )
    const total = evaluation.total ?? rolls.reduce((sum, r) => sum + r.appliedTotal, 0)
    return { rolls, total }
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
  const config = lastArg !== undefined && isRollConfig(lastArg) ? lastArg : undefined
  const rollArgs = (config === undefined ? args : args.slice(0, -1)) as RollArgument<T>[]

  const plans = rollArgs.map((arg, index) => planOf(arg, index + 1))
  // The dice of every argument and repeat count towards one bound (RDN 9.4).
  validateTotalRolls(
    plans.flatMap(plan => plan.dice.map(node => node.core.quantity * plan.notation.repeat))
  )
  // String faces have no total, so nothing may combine with them (RDN 4.2).
  if (
    plans.length > 1 &&
    plans.some(
      plan =>
        plan.dice.some(hasStringFaces) ||
        plan.options?.faces?.some(face => typeof face !== 'number') === true
    )
  ) {
    throw new ValidationError(
      'Cannot combine custom-faced dice (non-numeric faces) with other pools in a single roll — the result has no meaningful total. Roll them separately.'
    )
  }

  const source = sourceOf(config?.randomFn ?? Math.random)
  const perArgument = plans.map((plan, index) => rollPlan(plan, index + 1, source))
  const rolls = perArgument.flatMap(evaluations => evaluations.flatMap(e => e.rolls))
  const total = perArgument.flat().reduce((sum, e) => sum + e.total, 0)
  assertExact(total, rolls.map(r => r.notation).join(' '))

  const values = rolls.flatMap<number | T>(r => r.customResults ?? r.rolls)
  const [only] = perArgument
  const evaluations =
    perArgument.length === 1 && only !== undefined && only.length > 1 ? only : undefined
  return { rolls, values, total, ...(evaluations !== undefined ? { evaluations } : {}) }
}
