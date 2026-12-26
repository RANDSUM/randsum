// A die expression's roll record (RollRecord): what was rolled, its notation and
// description, a plain object of its parameters, and its steps, recorded as the
// roll ran: each modifier's effect on the dice, and the arithmetic after them.
import type { ModifierOptions, ParsedNotationOptions, RollOptions } from '../notation/types'
import { formatNotation, geometricDescription, optionsToDescription } from './describe'
import { dieWord } from './modifiers/words'
import { modifiersToDescription, modifiersToNotation } from './text'
import type {
  DiceNotation,
  RollArgument,
  RollExpression,
  RollOperator,
  RollParams,
  RollRecord,
  RollStep
} from '../types'
import type { DiceNode, DieCore, Modifier } from './ast'
import type { DiceOutcome, Evaluated, ModifierStep } from './evaluate'
import { type ArithmeticStep, applyArithmetic } from './layout'
import { TEXT, moduleOf } from './modifiers'
import type { OptionKey, OptionText } from './modifiers/types'
import { exact } from './roller'

/** The options object a die expression's modifiers and arithmetic write. */
export function modifiersOf(
  node: DiceNode,
  arithmetic: readonly ArithmeticStep[]
): ModifierOptions {
  const options: Record<string, unknown> = {}
  for (const m of node.modifiers) {
    const module = moduleOf(m)
    const key = module.option(m as never)
    options[key] = module.toOptions(m as never, options[key], node.core)
  }
  for (const step of arithmetic) {
    // Margin of Success is written into `minus` too, so a written `-N` adds to it.
    const current = options[step.option]
    options[step.option] =
      step.option === 'minus' && typeof current === 'number' ? current + step.value : step.value
  }
  return options as ModifierOptions
}

/** The special-die form a record names its die by, or undefined for a numbered die. */
export function special(node: DiceNode): ParsedNotationOptions | undefined {
  const { core } = node
  const base = { quantity: core.quantity, arithmetic: 'add' as const }
  if (core.type === 'geometric') return { ...base, sides: core.sides, dieType: 'geometric' }
  if (core.type === 'numbered') {
    return core.draw ? { ...base, sides: core.sides, dieType: 'draw' } : undefined
  }
  const sides = core.faces.length
  switch (core.alias) {
    case 'fate':
      return { ...base, sides, dieType: 'fate', fateVariant: sides === 5 ? 2 : 1 }
    case 'zero-bias':
      return { ...base, sides, dieType: 'zeroBias' }
    case 'coin':
      return { ...base, sides, dieType: 'coin' }
    default:
      return { ...base, sides, dieType: 'custom', customFaces: core.faces.map(String) }
  }
}

/** `Roll 1`, `Roll 1-2`; a repeat's later evaluations add their number: `Roll 1 (2)`. */
function keyFor(position: number, index: number, evaluation: number): string {
  const repeat = evaluation === 0 ? '' : ` (${evaluation + 1})`
  return `Roll ${position}${index === 0 ? '' : `-${index + 1}`}${repeat}`
}

/** What a record says about its die expression besides its dice: notation, words and parameters. */
interface Described<T> {
  /** The die alone, as the first step shows it: `4d6`, `2dF` */
  readonly die: string
  readonly notation: DiceNotation
  readonly description: string[]
  readonly parameters: RollParams<T>
}

/** A die expression's notation, description and parameters. */
function describe<T>(
  node: DiceNode,
  arithmetic: readonly ArithmeticStep[],
  subtract: boolean,
  key: string,
  index: number
): Described<T> {
  const modifiers = modifiersOf(node, arithmetic)
  const label = node.annotation === undefined ? {} : { label: node.annotation }
  const base = {
    quantity: node.core.quantity,
    arithmetic: subtract ? ('subtract' as const) : ('add' as const),
    modifiers,
    key
  }
  const die = special(node)
  const { core } = node
  if (die === undefined && core.type === 'numbered') {
    // A subtracted die expression after the first is written without its sign.
    const render: RollOptions = {
      quantity: core.quantity,
      sides: core.sides,
      arithmetic: subtract && index === 0 ? 'subtract' : 'add',
      modifiers,
      ...label
    }
    return {
      die: formatNotation({ quantity: core.quantity, sides: core.sides }),
      notation: formatNotation(render),
      description: optionsToDescription(render),
      parameters: { ...base, sides: core.sides }
    }
  }
  const q = core.quantity
  const prefix = q > 1 ? String(q) : ''
  const suffix = modifiersToNotation(modifiers)
  const described = modifiersToDescription(modifiers)
  const faces = core.type === 'faces' ? core.faces : []
  const numeric = faces.every(face => typeof face === 'number')
  const read = (die: string, first: string, parameters: RollParams<T>): Described<T> => ({
    die,
    notation: `${die}${suffix}` as DiceNotation,
    description: [first, ...described],
    parameters
  })
  switch (die?.dieType) {
    case 'fate': {
      const variant = die.fateVariant === 2 ? '.2' : ''
      const range = die.fateVariant === 2 ? ' from -2 to 2' : ''
      return read(`${q}dF${variant}`, `Roll ${q} Fate ${dieWord(q)}${range}`, {
        ...base,
        sides: faces.length,
        numericFaces: faces.map(Number)
      })
    }
    case 'zeroBias':
      return read(
        `${prefix}z${faces.length}`,
        `Roll ${q} ${faces.length}-sided ${dieWord(q)} from 0 to ${faces.length - 1}`,
        {
          ...base,
          sides: faces.length,
          numericFaces: faces.map(Number)
        }
      )
    case 'coin':
      return read(`${prefix}dc`, `Flip ${q} ${q === 1 ? 'coin' : 'coins'}`, {
        ...base,
        sides: 2,
        numericFaces: faces.map(Number)
      })
    case 'custom': {
      const list = faces.join(',')
      return read(`${prefix}d{${list}}`, `Roll ${q} ${dieWord(q)} with faces ${faces.join(', ')}`, {
        ...base,
        sides: faces.length,
        ...(numeric ? { numericFaces: faces.map(Number) } : { faces: faces.map(f => f as T) })
      })
    }
    case 'draw': {
      const values = q === 1 ? 'value' : 'values'
      return read(
        `${prefix}DD${die.sides}`,
        `Draw ${q} ${values} from 1 to ${die.sides} without replacement`,
        {
          ...base,
          sides: die.sides,
          draw: true
        }
      )
    }
    default:
      return read(`${prefix}g${die?.sides ?? 0}`, geometricDescription(q, die?.sides ?? 0), {
        ...base,
        sides: die?.sides ?? 0,
        geometric: true
      })
  }
}

/** A die expression's step words, said of a pool group's members. */
const membersFor = (text: string): string =>
  text.replace(/\bdice\b/g, 'members').replace(/\bdie\b/g, 'member')

/** The values in `from` that `minus` does not account for, as multisets. */
function without(from: readonly number[], minus: readonly number[]): number[] {
  // Counts, not indexOf and splice, so a large pool's diff stays linear
  const counts = new Map<number, number>()
  for (const value of minus) counts.set(value, (counts.get(value) ?? 0) + 1)
  return from.filter(value => {
    const left = counts.get(value) ?? 0
    if (left === 0) return true
    counts.set(value, left - 1)
    return false
  })
}

/** What a step changed: the dice it removed and added, and the dice it left. */
function changes(
  before: readonly number[],
  after: readonly number[]
): { removed: number[]; added: number[]; unchanged: number[] } {
  // Most steps on a large pool (counting, a total) change no die: skip the diff
  if (before.length === after.length && before.every((value, i) => value === after[i])) {
    return { removed: [], added: [], unchanged: [...after] }
  }
  const added = without(after, before)
  return { removed: without(before, after), added, unchanged: without(after, added) }
}

/** A modifier's own notation and words, as its options key writes them. */
function wording(key: OptionKey, value: unknown): { notation: string; description: string } {
  const text = TEXT[key] as OptionText<unknown>
  return {
    notation: text.notation(value) ?? '',
    description: text.describe(value).join(', ')
  }
}

/**
 * Where each die after a step was before it: its position in the pool the step
 * saw, or null for a die the step added. Modifiers change dice in place, add
 * dice at the end, remove dice (the earliest of tied dice first, Section 6.5.4)
 * or, for Sort, reorder them, so the positions follow from the two pools.
 */
export function originsOf(
  modifier: Modifier,
  before: readonly number[],
  after: readonly number[]
): (number | null)[] {
  if (modifier.type === 'sort') {
    // A stable sort: equal values keep their order. One queue of positions per value
    const queues = new Map<number, number[]>()
    before.forEach((value, i) => {
      const queue = queues.get(value)
      if (queue === undefined) queues.set(value, [i])
      else queue.push(i)
    })
    const next = new Map<number, number>()
    return after.map(value => {
      const k = next.get(value) ?? 0
      next.set(value, k + 1)
      return queues.get(value)?.[k] ?? null
    })
  }
  if (modifier.type === 'wild' && after.length < before.length) {
    // A wild 1 removes itself, the last die, then the highest of the rest (the earliest on a tie)
    const rest = before.slice(0, -1)
    const highest = rest.reduce((best, v, i) => (v > (rest[best] ?? -Infinity) ? i : best), 0)
    return rest.flatMap((_, i) => (i === highest ? [] : [i]))
  }
  if (after.length < before.length) {
    // The dice left, matched from the end, so the earliest tied die is the one removed
    const origins: (number | null)[] = Array.from({ length: after.length }, () => null)
    const state = { at: before.length - 1 }
    after.reduceRight<undefined>((_, value, j) => {
      while (state.at >= 0 && before[state.at] !== value) state.at -= 1
      origins[j] = state.at
      state.at -= 1
      return undefined
    }, undefined)
    return origins
  }
  return after.map((_, i) => (i < before.length ? i : null))
}

/** One modifier's step: the dice it removed, the dice it added and the rest. */
function modifierStep(
  step: ModifierStep,
  numbers: (faces: readonly (number | string)[]) => number[],
  core: DieCore
): RollStep & { readonly kind: 'rolls' } {
  const module = moduleOf(step.modifier)
  const modifier = module.option(step.modifier as never)
  const options = module.toOptions(step.modifier as never, undefined, core)
  const before = numbers(step.before)
  const after = numbers(step.after)
  const { removed, added, unchanged } = changes(before, after)
  const margin = step.modifier.type === 'margin'
  return {
    kind: 'rolls',
    modifier,
    // The notation as written (`kh3`, `KM`), the words from the modifier's meaning
    notation: step.modifier.text,
    description: margin
      ? `Subtract ${String(options)} from the total`
      : wording(modifier, options).description,
    unchanged,
    removed,
    added,
    ...(step.replacements !== undefined && step.replacements.length > 0
      ? { replacements: step.replacements }
      : {}),
    ...(step.explosions !== undefined && step.explosions.length > 0
      ? { explosions: step.explosions }
      : {}),
    pool: after,
    origins: originsOf(step.modifier, before, after),
    ...(step.total !== undefined && step.modifier.type !== 'sort' ? { total: step.total } : {})
  }
}

const OPERATIONS: Readonly<Record<RollOperator, (right: string) => string>> = {
  '+': right => `Add ${right}`,
  '-': right => `Subtract ${right}`,
  '*': right => `Multiply by ${right}`,
  '//': right => `Integer divide by ${right}`,
  '%': right => `Modulo ${right}`
}

/** A group's core, for its modifiers' object form: a pool of member totals. */
const GROUP_CORE: DieCore = { type: 'numbered', quantity: 0, sides: 0, draw: false }

/**
 * A roll's expression as it ran, from the evaluated tree: `keyOf` names the
 * record of each die expression.
 */
export function expressionOf(
  tree: Evaluated,
  source: string,
  keyOf: (node: DiceNode) => string
): RollExpression {
  const text = (span: { readonly start: number; readonly end: number }): string =>
    source.slice(span.start, span.end).trim()
  const walk = (e: Evaluated): RollExpression => {
    switch (e.type) {
      case 'dice':
        return {
          kind: 'dice',
          key: keyOf(e.outcome.node),
          notation: text(e.outcome.node.span),
          value: e.value
        }
      case 'number':
        return { kind: 'number', notation: text(e.node.span), value: e.value }
      case 'unary': {
        const operand = walk(e.operand)
        const notation = text(e.node.span)
        return e.node.type === 'unary' && e.node.op === '-'
          ? { kind: 'negate', operand, notation, description: 'Negate', value: e.value }
          : { ...operand, notation }
      }
      case 'paren':
        return {
          kind: 'parenthesis',
          operand: walk(e.operand),
          notation: text(e.node.span),
          value: e.value
        }
      case 'multiplyTotal': {
        const factor = e.node.type === 'multiplyTotal' ? e.node.factor : 1
        return {
          kind: 'multiplyTotal',
          factor,
          operand: walk(e.operand),
          notation: text(e.node.span),
          description: wording('multiplyTotal', factor).description,
          value: e.value
        }
      }
      case 'binary': {
        const left = walk(e.left)
        const right = walk(e.right)
        return {
          kind: 'operation',
          operator: e.node.op,
          left,
          right,
          notation: text(e.node.span),
          description: OPERATIONS[e.node.op](right.notation),
          value: e.value
        }
      }
      case 'group': {
        const { node, initial, steps } = e.outcome
        const numbers = (faces: readonly (number | string)[]): number[] => faces.map(Number)
        return {
          kind: 'group',
          members: e.members.map(walk),
          initial: [...initial],
          // A group's modifiers choose among members, so its words name members (RDN 10.9.2)
          steps: steps.map(step => {
            const made = modifierStep(step, numbers, GROUP_CORE)
            return { ...made, description: membersFor(made.description) }
          }),
          notation: text(node.span),
          description: 'Total each member',
          value: e.value
        }
      }
    }
  }
  return walk(tree)
}

/** A die expression's roll record. */
export function recordOf<T>(
  outcome: DiceOutcome,
  arithmetic: readonly ArithmeticStep[],
  subtract: boolean,
  argument: RollArgument<T>,
  position: number,
  index: number,
  evaluation = 0
): RollRecord<T> {
  const { node } = outcome
  const { core } = node
  const { die, notation, description, parameters } = describe<T>(
    node,
    arithmetic,
    subtract,
    keyFor(position, index, evaluation),
    index
  )
  const words = core.type === 'faces' && parameters.faces !== undefined
  // Word faces are recorded by position, the words themselves in `customResults`.
  // Numbered and numeric-faced dice already hold numbers: the arrays are the
  // evaluation's own copies, so they are used as they are
  const numbers = (faces: readonly (number | string)[]): number[] =>
    words && core.type === 'faces'
      ? faces.map(face => core.faces.indexOf(face) + 1)
      : (faces as number[])
  const initialRolls = numbers(outcome.initial)
  const rolls = numbers(outcome.pool)
  // String faces have no total (Section 4.2): positions are not to be summed.
  const total =
    outcome.total === null
      ? null
      : exact(applyArithmetic(outcome.total, arithmetic), `The total of "${notation}"`)
  const first: RollStep = {
    kind: 'rolls',
    notation: die,
    description: description[0] ?? notation,
    unchanged: [...initialRolls],
    removed: [],
    added: [],
    pool: [...initialRolls],
    origins: initialRolls.map(() => null)
  }
  const steps: RollStep[] = [
    first,
    ...outcome.steps.map(step => modifierStep(step, numbers, core)),
    ...arithmetic.map(
      (step): RollStep => ({
        kind: 'arithmetic',
        modifier: step.option,
        ...wording(step.option, step.value),
        value: step.value
      })
    )
  ]
  const faces = parameters.faces
  return {
    argument,
    notation,
    description,
    ...(node.annotation !== undefined ? { label: node.annotation } : {}),
    parameters,
    initialRolls,
    rolls,
    ...(faces !== undefined ? { customResults: initialRolls.map(p => faces[p - 1] as T) } : {}),
    steps,
    appliedTotal: total === null ? null : subtract ? -total : total,
    total
  }
}
