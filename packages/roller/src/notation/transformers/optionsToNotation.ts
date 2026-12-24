import type { DiceNotation, ParsedDieType, RollOptions } from '../types'
import { NotationParseError } from '../../errors'
import { parseNotation } from '../lexer/parse'
import { modifiersToNotation } from './modifiersToStrings'
import { optionsToSidesFaces } from './optionsToSidesFaces'
import { trimWhitespace } from '../text'

/** What the parser records about a special die, beside the plain roll options. */
interface ParsedDie {
  dieType?: ParsedDieType | undefined
  fateVariant?: 1 | 2 | undefined
  customFaces?: readonly string[] | undefined
}

/**
 * The die of a pool as notation. Options parsed from a string carry the die they
 * were written with, so `z6` renders as `1z6` and not as the `1d6` its sides suggest.
 * Percentile stays `d100`, which is the same die.
 */
function formatDie(
  quantity: number,
  sides: number,
  { dieType, fateVariant, customFaces }: ParsedDie
): string {
  switch (dieType) {
    case 'zeroBias':
      return `${quantity}z${sides}`
    case 'coin':
      return `${quantity}dc`
    case 'geometric':
      return `${quantity}g${sides}`
    case 'draw':
      return `${quantity}DD${sides}`
    case 'fate':
      return `${quantity}dF${fateVariant === 2 ? '.2' : ''}`
    case 'custom':
      return customFaces === undefined
        ? `${quantity}d${sides}`
        : `${quantity}d{${customFaces.join(',')}}`
    default:
      return `${quantity}d${sides}`
  }
}

/**
 * Split the arithmetic run (`+3`, `*2`, `//4`, `%5`, `**2`) off the end of a
 * die expression's notation, in one backward pass (no backtracking regex).
 */
function trailingArithmetic(text: string): { body: string; ops: string[] } {
  const ops: string[] = []
  const isDigit = (c: string | undefined): boolean => c !== undefined && c >= '0' && c <= '9'
  const scan = { end: text.length }
  for (;;) {
    const digitsEnd = scan.end
    const at = { i: digitsEnd }
    while (at.i > 0 && isDigit(text[at.i - 1])) at.i--
    if (at.i === digitsEnd || at.i === 0) break
    const prev = text[at.i - 1]
    const before = text[at.i - 2]
    const width =
      prev === '*'
        ? before === '*'
          ? 2
          : 1
        : prev === '/' && before === '/'
          ? 2
          : prev === '%' || prev === '+' || prev === '-'
            ? 1
            : 0
    if (width === 0) break
    ops.push(text.slice(at.i - width, digitsEnd))
    scan.end = at.i - width
  }
  return { body: text.slice(0, scan.end), ops: ops.reverse() }
}

/**
 * Render options as notation without re-validating it. Internal: only for
 * options the parser produced from notation it already accepted.
 */
export function formatNotation<T = string>(options: RollOptions<T> & ParsedDie): DiceNotation {
  const { modifiers, quantity = 1, arithmetic, label } = options
  const { sides } = optionsToSidesFaces(options)
  const annotation = label === undefined ? '' : `[${label}]`
  const text = `${formatDie(quantity, sides, options)}${modifiersToNotation(modifiers)}`
  // Options run their arithmetic in key order, notation by precedence (RDN 8.7):
  // `{ plus: 3, multiply: 2 }` is (x+3)*2, so it is written `(1d6+3)*2`, and a
  // subtracted pool with a `+N` or `-N` of its own is written `-(1d6+2)`.
  const { body, ops } = trailingArithmetic(text)
  const grouped = ops.reduce(
    (acc, op) => {
      const multiplicative = /^(?:\*(?!\*)|\/\/|%)/.test(op)
      return multiplicative && acc.additive
        ? { text: `(${acc.text})${op}`, additive: false }
        : { text: acc.text + op, additive: acc.additive || /^[+-]/.test(op) }
    },
    { text: body, additive: false }
  )
  // An annotation after arithmetic names the die expression before it (RDN 8.8).
  const signed =
    arithmetic === 'subtract'
      ? grouped.additive
        ? `-(${grouped.text})`
        : `-${grouped.text}`
      : grouped.text
  return `${signed}${annotation}` as DiceNotation
}

/** Render options as notation and check that it parses. Internal: `roll()` labels its records with it. */
export function checkedNotation<T = string>(options: RollOptions<T> & ParsedDie): DiceNotation {
  const proposed = formatNotation(options)
  if (!parseNotation(proposed).valid) {
    throw new NotationParseError(proposed, 'Generated notation is invalid', undefined, {
      value: options
    })
  }
  return proposed
}

/** A face as `d{...}` writes it, or an error when the notation cannot hold it. */
function faceText(face: unknown): string {
  const text = typeof face === 'string' || typeof face === 'number' ? String(face) : ''
  if (text === '' || text !== trimWhitespace(text) || /[,{}]/.test(text)) {
    throw new NotationParseError(
      String(face),
      'A die face in notation is text or a number, without commas, braces or outer spaces',
      undefined,
      { value: face }
    )
  }
  return text
}

/**
 * Converts roll options to RANDSUM dice notation string.
 *
 * A `sides` array becomes a custom die: `{ sides: ['fire', 'ice'] }` is
 * `1d{fire,ice}`. Numeric faces add up as their own values in notation.
 *
 * @template T - Type for custom dice faces
 * @param options - Roll options to convert
 * @returns Dice notation string (e.g., "4d6L", "2d20H+5")
 * @throws NotationParseError if the generated notation is invalid, or a face cannot be written
 */
export function optionsToNotation<T = string>(options: RollOptions<T>): DiceNotation {
  return checkedNotation(
    Array.isArray(options.sides)
      ? { ...options, dieType: 'custom', customFaces: options.sides.map(faceText) }
      : options
  )
}
