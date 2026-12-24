import { parseNotation } from '../notation/lexer/parse'
import { parsedToOptions } from '../notation/parse/notationToOptions'
import {
  geometricDescription,
  optionsToDescription
} from '../notation/transformers/optionsToDescription'
import { checkedNotation, formatNotation } from '../notation/transformers/optionsToNotation'
import { optionsToSidesFaces } from '../notation/transformers/optionsToSidesFaces'
import {
  modifiersToDescription,
  modifiersToNotation
} from '../notation/transformers/modifiersToStrings'
import type { ModifierOptions, ParsedNotationOptions } from '../notation/types'
import { validateRollOptions } from '../lib/optionsValidation'
import { validateModifiers } from '../modifiers/registry'
import { validateMaxQuantity, validateMaxSides, validateTotalRolls } from '../lib/utils/validation'
import { ModifierError, ValidationError } from '../errors'
import type { DiceNotation } from '../types'
import type { RollArgument, RollOptions, RollParams } from '../types'
import type { ExprNode } from '../notation/lexer/expression'
import { trimWhitespace } from '../notation/text'

const FATE_STANDARD_FACES = [-1, 0, 1]
const FATE_EXTENDED_FACES = [-2, -1, 0, 1, 2]
const COIN_FACES = [0, 1]

function isAllNumeric(values: readonly string[]): boolean {
  return values.every(v => /^-?\d+$/.test(trimWhitespace(v)))
}

/**
 * The only modifiers a geometric die takes (spec 4.3): the Total-channel Scale
 * modifiers. Its pool holds every roll of every sequence, not one value per die,
 * so a modifier that reads or changes individual dice (drop, keep, count, ...)
 * would act on rolls rather than dice.
 */
const GEOMETRIC_MODIFIERS: ReadonlySet<keyof ModifierOptions> = new Set([
  'plus',
  'minus',
  'multiply',
  'integerDivide',
  'modulo',
  'multiplyTotal'
])

function rejectGeometricPoolModifiers(modifiers: ModifierOptions, notation: string): void {
  const name = (Object.keys(modifiers) as (keyof ModifierOptions)[]).find(
    key => modifiers[key] !== undefined && !GEOMETRIC_MODIFIERS.has(key)
  )
  if (name !== undefined) {
    throw new ModifierError(
      name,
      `Pool modifiers are not supported on geometric dice (${notation})`,
      {
        path: `modifiers.${name}`,
        notation
      }
    )
  }
}

function keyFor(position: number, index: number): string {
  return `Roll ${position}${index === 0 ? '' : `-${index + 1}`}`
}

/**
 * Build RollParams for a special die directly from its parsed options. The
 * die-type semantics come from the lexer (via `parsedToOptions`) — there are no
 * private die-type regexes here. Returns null for standard/percentile pools
 * (handled by the generic path). Modifiers bound to the die are carried through
 * and rendered after the special core, exactly as for a standard pool.
 */
function specialOptionsToParams<T>(
  options: ParsedNotationOptions,
  argument: RollArgument<T>,
  key: string
): RollParams<T> | null {
  const { dieType, quantity, arithmetic, sides } = options
  if (dieType === undefined || dieType === 'standard' || dieType === 'percentile') return null
  const arg = argument as DiceNotation
  const q = quantity
  const qPrefix = q > 1 ? String(q) : ''
  const modifiers = options.modifiers ?? {}
  const suffix = modifiersToNotation(modifiers)
  const modifierDescription = modifiersToDescription(modifiers)

  switch (dieType) {
    case 'fate': {
      const faces = options.fateVariant === 2 ? FATE_EXTENDED_FACES : FATE_STANDARD_FACES
      const variant = options.fateVariant === 2 ? '.2' : ''
      const notation = `${q}dF${variant}${suffix}` as DiceNotation
      return {
        quantity: q,
        sides: faces.length,
        numericFaces: faces,
        arithmetic,
        modifiers,
        key,
        argument: arg,
        notation,
        description: [`Roll ${q}dF${variant}`, ...modifierDescription]
      }
    }
    case 'zeroBias': {
      const faces = Array.from({ length: sides }, (_, i) => i)
      const notation = `${qPrefix}z${sides}${suffix}` as DiceNotation
      return {
        quantity: q,
        sides,
        numericFaces: faces,
        arithmetic,
        modifiers,
        key,
        argument: arg,
        notation,
        description: [`Roll ${q}z${sides}`, ...modifierDescription]
      }
    }
    case 'coin': {
      // Tails shows 0 and heads 1, so a coin's total counts its heads (RDN 4.5.4).
      const notation = `${qPrefix}dc${suffix}` as DiceNotation
      return {
        quantity: q,
        sides: 2,
        numericFaces: COIN_FACES,
        arithmetic,
        modifiers,
        key,
        argument: arg,
        notation,
        description: [`Flip ${q} ${q === 1 ? 'coin' : 'coins'}`, ...modifierDescription]
      }
    }
    case 'custom': {
      const rawFaces = options.customFaces ?? []
      const facesStr = rawFaces.join(',')
      const notation = `${qPrefix}d{${facesStr}}${suffix}` as DiceNotation
      const description = [`Roll ${q}d{${facesStr}}`, ...modifierDescription]
      if (isAllNumeric(rawFaces)) {
        return {
          quantity: q,
          sides: rawFaces.length,
          numericFaces: rawFaces.map(Number),
          arithmetic,
          modifiers,
          key,
          argument: arg,
          notation,
          description
        }
      }
      return {
        quantity: q,
        sides: rawFaces.length,
        faces: rawFaces.map(f => f as T),
        arithmetic,
        modifiers,
        key,
        argument: arg,
        notation,
        description
      }
    }
    case 'draw': {
      const notation = `${qPrefix}DD${sides}${suffix}` as DiceNotation
      return {
        quantity: q,
        sides,
        draw: true,
        arithmetic,
        modifiers,
        key,
        argument: arg,
        notation,
        description: [`Draw ${q} from d${sides}`, ...modifierDescription]
      }
    }
    case 'geometric': {
      const notation = `${qPrefix}g${sides}${suffix}` as DiceNotation
      return {
        quantity: q,
        sides,
        geometric: true,
        arithmetic,
        modifiers,
        key,
        argument: arg,
        notation,
        description: [geometricDescription(q, sides), ...modifierDescription]
      }
    }
    default:
      return null
  }
}

/**
 * Map a single options object (from notation parsing or a caller-supplied options
 * argument) to fully-resolved RollParams. Standard and percentile pools use the
 * generic transformers; special dice are built by `specialOptionsToParams`.
 *
 * Modifiers are validated here, against the resolved pool, so the notation and
 * options entry paths share one check (`1d6L` fails exactly like
 * `{ sides: 6, quantity: 1, modifiers: { drop: { lowest: 1 } } }`).
 */
function optionsToParams<T>(
  options: RollOptions<T> | ParsedNotationOptions,
  argument: RollArgument<T>,
  position: number,
  index: number
): RollParams<T> {
  const suppliedKey = 'key' in options ? options.key : undefined
  const key = suppliedKey ?? keyFor(position, index)

  // A special die resolves its faces (dF, zN, d{...}) before validation; a
  // standard pool must be validated before rendering, which rejects bad values.
  const special = specialOptionsToParams<T>(options as ParsedNotationOptions, argument, key)
  if (special?.geometric === true) rejectGeometricPoolModifiers(special.modifiers, special.notation)
  validateModifiers(
    options.modifiers ?? {},
    special
      ? {
          sides: special.sides,
          quantity: special.quantity,
          ...(special.numericFaces ? { faces: special.numericFaces } : {})
        }
      : { sides: optionsToSidesFaces(options).sides, quantity: options.quantity ?? 1 }
  )
  return special ?? genericOptionsToParams<T>(options, argument, key, index)
}

function genericOptionsToParams<T>(
  options: RollOptions<T> | ParsedNotationOptions,
  argument: RollArgument<T>,
  key: string,
  index: number
): RollParams<T> {
  const {
    quantity = 1,
    arithmetic = 'add',
    modifiers = {},
    label,
    // Parse-only discriminants and key are pulled out so they never leak onto RollParams.
    dieType: _dieType,
    fateVariant: _fateVariant,
    customFaces: _customFaces,
    key: _key,
    ...restOptions
  } = options as RollOptions<T> & Partial<ParsedNotationOptions> & { key?: unknown }

  // A leading-signed FIRST pool (e.g. `-4d6`) renders its sign in the notation and
  // description; an additional subtractive pool inside a multi-pool string (e.g.
  // the `1d8` of `1d20-1d8`) carries `arithmetic: 'subtract'` but renders without
  // the sign. Normalize the render-only options for the latter.
  const renderOptions =
    index > 0 && arithmetic === 'subtract'
      ? ({ ...options, arithmetic: 'add' } as typeof options)
      : options

  return {
    ...restOptions,
    ...optionsToSidesFaces(options),
    key,
    modifiers,
    quantity,
    arithmetic,
    argument,
    ...(label !== undefined ? { label } : {}),
    // Notation the parser already accepted renders without a second parse.
    notation:
      typeof argument === 'string' ? formatNotation(renderOptions) : checkedNotation(renderOptions),
    description: optionsToDescription(renderOptions)
  }
}

/**
 * Convert a non-string roll argument (number or options object) to options.
 */
function nonStringOptions<T>(argument: Exclude<RollArgument<T>, string>): RollOptions<T>[] {
  if (typeof argument === 'number') {
    const options = { quantity: 1, sides: argument }
    validateRollOptions(options)
    return [options]
  }
  validateRollOptions(argument)
  return [argument]
}

/**
 * Resolve the pools of an accepted notation string to RollParams, enforcing the
 * size limits and validating every modifier against its pool. Throws a
 * RandsumError for anything `roll()` would reject before rolling;
 * `validateNotation` calls it so that "valid" means "rolls".
 */
export function notationOptionsToParams<T>(
  argument: string,
  allOptions: readonly ParsedNotationOptions[],
  position: number
): RollParams<T>[] {
  for (const options of allOptions) {
    validateMaxQuantity(options.quantity)
    validateMaxSides(options.sides)
  }
  validateTotalRolls(allOptions.map(options => options.quantity))
  const params = allOptions.map((options, index) =>
    optionsToParams<T>(options, argument as RollArgument<T>, position, index)
  )
  validateStringFacesAlone(params)
  return params
}

/**
 * Reject string faces (`d{H,T}`) beside any other pool, a repeat or arithmetic included: such a
 * pool has no numeric total, so a summed result would read as a genuine zero.
 * Checked before rolling, so `validateNotation` reports what `roll()` refuses.
 */
export function validateStringFacesAlone<T>(
  params: readonly RollParams<T>[],
  arithmetic = false
): void {
  const stringFaces = params.some(p => p.faces !== undefined && p.numericFaces === undefined)
  if ((params.length > 1 || arithmetic) && stringFaces) {
    throw new ValidationError(
      'Cannot combine custom-faced dice (non-numeric faces) with other pools in a single roll — the result has no meaningful total. Roll them separately.'
    )
  }
}

const ARITHMETIC_KEYS = ['plus', 'minus', 'multiply', 'multiplyTotal', 'integerDivide', 'modulo']

function hasArithmetic<T>(params: RollParams<T>): boolean {
  const modifiers: object = params.modifiers
  return params.arithmetic === 'subtract' || ARITHMETIC_KEYS.some(key => key in modifiers)
}

/**
 * A roll argument resolved for rolling: its die expressions, how many times its
 * notation repeats, and for arithmetic a signed sum cannot express, the
 * expression that totals each evaluation (RDN 8.7, 8.10).
 */
export interface ArgumentPlan<T> {
  readonly params: RollParams<T>[]
  readonly evaluations: number
  readonly expression?: ExprNode
}

export function planArgument<T>(argument: RollArgument<T>, position: number): ArgumentPlan<T> {
  if (typeof argument !== 'string') {
    return { params: parseArguments(argument, position), evaluations: 1 }
  }
  const parsed = parseNotation(argument)
  if (!parsed.valid) {
    throw new ValidationError(`"${argument}" is not valid dice notation`, {
      notation: argument,
      value: argument
    })
  }
  const params = notationOptionsToParams<T>(argument, parsedToOptions(argument, parsed), position)
  const evaluations = parsed.repeats.reduce((n, { count }) => n * count, 1)
  // String faces have no total, so no arithmetic may touch them either (RDN 8.7).
  const arithmetic = parsed.expression !== undefined || params.some(hasArithmetic)
  validateStringFacesAlone(params, arithmetic)
  return {
    params,
    evaluations,
    ...(parsed.expression !== undefined ? { expression: parsed.expression } : {})
  }
}

/**
 * Convert a roll argument to fully resolved roll parameters.
 *
 * A notation string is parsed once: `parseNotation` decides validity (throwing on
 * anything it rejects, including oversized input), and `parsedToOptions` turns
 * that same parse into one options object per pool — carrying special-die
 * semantics — which are mapped to RollParams here.
 *
 * @param argument - The roll argument (notation, number, or options)
 * @param position - Position in multi-roll expressions (for key naming)
 * @returns Array of resolved roll parameters
 */
export function parseArguments<T>(argument: RollArgument<T>, position: number): RollParams<T>[] {
  if (typeof argument === 'string') {
    const parsed = parseNotation(argument)
    if (!parsed.valid) {
      throw new ValidationError(`"${argument}" is not valid dice notation`, {
        notation: argument,
        value: argument
      })
    }
    return notationOptionsToParams<T>(argument, parsedToOptions(argument, parsed), position)
  }

  return nonStringOptions<T>(argument).map((options, index) =>
    optionsToParams<T>(options, argument, position, index)
  )
}
