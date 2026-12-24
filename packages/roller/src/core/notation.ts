// Notation read without rolling: its options objects, whether it is valid, and
// the reason when it is not.
import { type ErrorCode, NotationParseError, RandsumError } from '../errors'
import type {
  DiceNotation,
  InvalidValidationResult,
  ParsedNotationOptions,
  ValidValidationResult,
  ValidationResult
} from '../notation/types'
import { optionsToDescription } from './describe'
import { formatNotation } from './describe'
import type { DiceNode, Notation } from './ast'
import { diceOf } from './check'
import { layout, subtracted } from './layout'
import { parse } from './parser'
import { modifiersOf, special } from './records'

/** One die expression as an options object. */
export function optionsOf(
  node: DiceNode,
  subtract: boolean,
  arithmetic: Parameters<typeof modifiersOf>[1]
): ParsedNotationOptions {
  const modifiers = modifiersOf(node, arithmetic)
  const die = special(node)
  const { core } = node
  const percentile = core.type === 'numbered' && core.percentile === true
  return {
    quantity: core.quantity,
    arithmetic: subtract ? 'subtract' : 'add',
    sides: die?.sides ?? (core.type === 'faces' ? core.faces.length : core.sides),
    ...(node.annotation === undefined ? {} : { label: node.annotation }),
    ...(Object.keys(modifiers).length > 0 ? { modifiers } : {}),
    ...(percentile ? { dieType: 'percentile' as const } : {}),
    ...(die?.dieType === undefined ? {} : { dieType: die.dieType }),
    ...(die?.fateVariant === undefined ? {} : { fateVariant: die.fateVariant }),
    ...(die?.customFaces === undefined ? {} : { customFaces: die.customFaces })
  }
}

/** The options objects of a parsed notation: one per die expression, per repeat. */
export function optionsOfNotation(parsed: Notation): ParsedNotationOptions[] {
  const pools = layout(parsed.expression)
  const minus = subtracted(parsed.expression)
  const once =
    pools === undefined
      ? diceOf(parsed.expression).map(node => optionsOf(node, minus.has(node), []))
      : pools.map(pool => optionsOf(pool.node, pool.subtract, pool.arithmetic))
  return Array.from({ length: parsed.repeat }, () => once).flat()
}

/**
 * Converts notation to options objects, one per die expression and repeat.
 * Throws NotationParseError on invalid notation.
 */
export function notationToOptions(notation: string): ParsedNotationOptions[] {
  return optionsOfNotation(parse(notation))
}

/**
 * The expression of a notation a sum of its die expressions cannot say, without
 * whitespace or its repeat (`(1d8+4)*2`), or undefined.
 */
function expressionText(parsed: Notation): string | undefined {
  if (layout(parsed.expression) !== undefined) return undefined
  const { start, end } = parsed.expression.span
  return parsed.source.slice(start, end).replace(/\s+/g, '')
}

function invalid(notation: string, error: RandsumError<ErrorCode>): InvalidValidationResult {
  const position = error.context?.position
  return {
    valid: false,
    argument: notation,
    error: {
      message: error.message,
      argument: notation,
      code: error.code,
      ...(position !== undefined ? { position } : {})
    }
  }
}

/** Validates notation without rolling: valid means `roll()` rolls it. */
export function validateNotation(notation: string): ValidationResult {
  if (typeof notation !== 'string') {
    return invalid(
      String(notation),
      new NotationParseError(String(notation), 'Notation is a string')
    )
  }
  try {
    const parsed = parse(notation)
    const options = optionsOfNotation(parsed)
    const expression = expressionText(parsed)
    const result: ValidValidationResult = {
      valid: true,
      argument: notation as DiceNotation,
      options,
      notation: options.map(o => formatNotation(o)),
      description: options.map(o => optionsToDescription(o)),
      ...(expression !== undefined ? { expression } : {}),
      error: null
    }
    return result
  } catch (error) {
    if (error instanceof RandsumError) return invalid(notation, error)
    throw error
  }
}

/** Whether a value is valid dice notation. */
export function isDiceNotation(argument: unknown): argument is DiceNotation {
  return typeof argument === 'string' && validateNotation(argument).valid
}
