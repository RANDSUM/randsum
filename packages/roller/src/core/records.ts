// A die expression's roll record (RollRecord): its parameters in options-object
// form, its description and notation, and the trace of what each modifier did.
import type { ModifierOptions, ParsedNotationOptions, RollOptions } from '../notation/types'
import {
  geometricDescription,
  optionsToDescription
} from '../notation/transformers/optionsToDescription'
import { formatNotation } from '../notation/transformers/optionsToNotation'
import {
  modifiersToDescription,
  modifiersToNotation
} from '../notation/transformers/modifiersToStrings'
import { createModifierLog } from './log'
import type { DiceNotation, ModifierLog, RollArgument, RollParams, RollRecord } from '../types'
import type { DiceNode } from './ast'
import type { DiceOutcome } from './evaluate'
import { type ArithmeticStep, applyArithmetic } from './layout'
import { moduleOf } from './modifiers'
import type { OptionKey } from './modifiers/types'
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

function keyFor(position: number, index: number): string {
  return `Roll ${position}${index === 0 ? '' : `-${index + 1}`}`
}

/** A die expression's record parameters, notation and description. */
export function paramsOf<T>(
  node: DiceNode,
  arithmetic: readonly ArithmeticStep[],
  subtract: boolean,
  argument: RollArgument<T>,
  position: number,
  index: number
): RollParams<T> {
  const modifiers = modifiersOf(node, arithmetic)
  const key = keyFor(position, index)
  const label = node.annotation === undefined ? {} : { label: node.annotation }
  const sign = subtract ? 'subtract' : 'add'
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
      sides: core.sides,
      key,
      modifiers,
      quantity: core.quantity,
      arithmetic: sign,
      argument,
      ...label,
      notation: formatNotation(render),
      description: optionsToDescription(render)
    }
  }
  const q = core.quantity
  const prefix = q > 1 ? String(q) : ''
  const suffix = modifiersToNotation(modifiers)
  const described = modifiersToDescription(modifiers)
  const base = { quantity: q, arithmetic: sign, modifiers, key, argument, ...label } as const
  const faces = core.type === 'faces' ? core.faces : []
  const numeric = faces.every(face => typeof face === 'number')
  switch (die?.dieType) {
    case 'fate': {
      const variant = die.fateVariant === 2 ? '.2' : ''
      return {
        ...base,
        sides: faces.length,
        numericFaces: faces.map(Number),
        notation: `${q}dF${variant}${suffix}` as DiceNotation,
        description: [`Roll ${q}dF${variant}`, ...described]
      }
    }
    case 'zeroBias':
      return {
        ...base,
        sides: faces.length,
        numericFaces: faces.map(Number),
        notation: `${prefix}z${faces.length}${suffix}` as DiceNotation,
        description: [`Roll ${q}z${faces.length}`, ...described]
      }
    case 'coin':
      return {
        ...base,
        sides: 2,
        numericFaces: faces.map(Number),
        notation: `${prefix}dc${suffix}` as DiceNotation,
        description: [`Flip ${q} ${q === 1 ? 'coin' : 'coins'}`, ...described]
      }
    case 'custom': {
      const list = faces.join(',')
      return {
        ...base,
        sides: faces.length,
        ...(numeric ? { numericFaces: faces.map(Number) } : { faces: faces.map(f => f as T) }),
        notation: `${prefix}d{${list}}${suffix}` as DiceNotation,
        description: [`Roll ${q}d{${list}}`, ...described]
      }
    }
    case 'draw':
      return {
        ...base,
        sides: die.sides,
        draw: true,
        notation: `${prefix}DD${die.sides}${suffix}` as DiceNotation,
        description: [`Draw ${q} from d${die.sides}`, ...described]
      }
    default:
      return {
        ...base,
        sides: die?.sides ?? 0,
        geometric: true,
        notation: `${prefix}g${die?.sides ?? 0}${suffix}` as DiceNotation,
        description: [geometricDescription(q, die?.sides ?? 0), ...described]
      }
  }
}

const TOTAL_KEYS: ReadonlySet<string> = new Set([
  'count',
  'subtractFailures',
  'deductFailures',
  'marginBelow',
  'sort',
  'plus',
  'minus',
  'multiply',
  'integerDivide',
  'modulo',
  'multiplyTotal'
])

/** The trace of a die expression: one log per options key, in the order they ran. */
function logsOf(
  outcome: DiceOutcome,
  modifiers: ModifierOptions,
  arithmetic: readonly ArithmeticStep[],
  numbers: (faces: readonly (number | string)[]) => number[]
): ModifierLog[] {
  const logs: { key: OptionKey; before: number[]; after: number[]; log: ModifierLog }[] = []
  for (const step of outcome.steps) {
    const key = moduleOf(step.modifier).option(step.modifier as never)
    const before = numbers(step.before)
    const after = numbers(step.after)
    const last = logs.at(-1)
    // Modifiers that write one options key (`L` then `H`) are one log.
    const from = last?.key === key ? last.before : before
    const replacements = [
      ...(last?.key === key ? (last.log.replacements ?? []) : []),
      ...(step.replacements ?? [])
    ]
    const explosions = [
      ...(last?.key === key ? (last.log.explosions ?? []) : []),
      ...(step.explosions ?? [])
    ]
    const log = createModifierLog(
      key,
      modifiers[key] as ModifierLog['options'],
      from,
      after,
      replacements,
      explosions
    )
    if (last?.key === key) logs[logs.length - 1] = { key, before: from, after, log }
    else logs.push({ key, before, after, log })
  }
  for (const step of arithmetic) {
    logs.push({
      key: step.option,
      before: [],
      after: [],
      log: { modifier: step.option, options: step.value, added: [], removed: [] }
    })
  }
  // One log per options key, in the order they run: the object's order, pool
  // modifiers before total ones (Section 6.3). A key that did nothing
  // (`drop: { lowest: 0 }`) still has its empty log.
  const keys = Object.keys(modifiers) as OptionKey[]
  const order = [...keys.filter(k => !TOTAL_KEYS.has(k)), ...keys.filter(k => TOTAL_KEYS.has(k))]
  return order.map(
    key =>
      logs.find(entry => entry.key === key)?.log ?? {
        modifier: key,
        options: modifiers[key] as ModifierLog['options'],
        added: [],
        removed: []
      }
  )
}

/** A die expression's roll record. */
export function recordOf<T>(
  params: RollParams<T>,
  outcome: DiceOutcome,
  arithmetic: readonly ArithmeticStep[],
  customFaces?: readonly T[]
): RollRecord<T> {
  const { core } = outcome.node
  const stringFaces = core.type === 'faces' && params.faces !== undefined
  // String faces are recorded by position, their faces in `customResults`.
  const numbers = (faces: readonly (number | string)[]): number[] =>
    stringFaces && core.type === 'faces'
      ? faces.map(face => core.faces.indexOf(face) + 1)
      : faces.map(Number)
  const initialRolls = numbers(outcome.initial)
  const rolls = numbers(outcome.pool)
  const diceTotal = outcome.total ?? rolls.reduce((sum, v) => sum + v, 0)
  const total = exact(applyArithmetic(diceTotal, arithmetic), `The total of "${params.notation}"`)
  const faces = customFaces ?? params.faces
  return {
    ...(faces !== undefined ? { customResults: initialRolls.map(p => faces[p - 1] as T) } : {}),
    parameters: params,
    argument: params.argument,
    notation: params.notation,
    description: params.description,
    ...(params.label !== undefined ? { label: params.label } : {}),
    initialRolls,
    modifierLogs: logsOf(outcome, params.modifiers, arithmetic, numbers),
    rolls,
    appliedTotal: params.arithmetic === 'subtract' ? -total : total,
    total
  }
}
