// Options objects as notation and as descriptions.
import { NotationParseError } from '../errors'
import type {
  DiceNotation,
  ParsedDieType,
  ParsedNotationOptions,
  RollOptions
} from '../notation/types'
import { trimWhitespace } from '../notation/text'
import { parse } from './parser'
import { modifiersToDescription, modifiersToNotation } from './text'

export function optionsToSidesFaces<T>({ sides }: RollOptions<T>): {
  sides: number
  faces?: T[]
} {
  if (Array.isArray(sides)) {
    return { sides: sides.length, faces: sides }
  }
  return { sides }
}

/** The description of a geometric pool (spec 4.3): each die rolls again on its maximum. */
export function geometricDescription(quantity: number, sides: number): string {
  return `Roll ${quantity}g${sides} (geometric: roll again on each ${sides}, summing all rolls)`
}

/**
 * The special-die discriminants a parsed pool may carry. Present only when the
 * options came from `notationToOptions` for a special die; absent for plain
 * `RollOptions`. Read so that `validateNotation` describes a special die with its
 * own semantics (e.g. `4dF` -> "Roll 4dF") instead of a generic sides count —
 * matching the description `roll()` emits for the same notation, so the two public
 * surfaces stay unified.
 */
type SpecialDiscriminants = Partial<
  Pick<ParsedNotationOptions, 'dieType' | 'fateVariant' | 'customFaces'>
>

/**
 * Render the special-die core line, mirroring the string `roll()` produces in
 * `parseArguments.specialOptionsToParams`. Returns null for standard and
 * percentile pools: percentile is genuinely d100, so the generic
 * "Roll 1 100-sided die" is already correct, and standard pools have no special
 * semantics to surface.
 */
function specialCoreDescription(
  quantity: number,
  sides: number,
  special: SpecialDiscriminants
): string | null {
  switch (special.dieType) {
    case 'fate':
      return `Roll ${quantity}dF${special.fateVariant === 2 ? '.2' : ''}`
    case 'zeroBias':
      return `Roll ${quantity}z${sides}`
    case 'coin':
      return `Flip ${quantity} ${quantity === 1 ? 'coin' : 'coins'}`
    case 'custom':
      return `Roll ${quantity}d{${(special.customFaces ?? []).join(',')}}`
    case 'draw':
      return `Draw ${quantity} from d${sides}`
    case 'geometric':
      return geometricDescription(quantity, sides)
    default:
      return null
  }
}

/**
 * Converts roll options to a human-readable description.
 *
 * @template T - Type for custom dice faces
 * @param options - Roll options to describe
 * @returns Array of description strings
 */
export function optionsToDescription<T = string>(
  options: RollOptions<T> & SpecialDiscriminants
): string[] {
  const { modifiers, quantity = 1, arithmetic } = options
  const { sides, faces = [] } = optionsToSidesFaces(options)

  // A special die is described by its own core line plus its modifiers, exactly
  // as `roll()` renders it.
  const modifierDescription = modifiersToDescription(modifiers)
  const specialCore = specialCoreDescription(quantity, sides, options)
  if (specialCore !== null) return [specialCore, ...modifierDescription]

  const descriptor = quantity === 1 ? 'die' : 'dice'
  const coreDescription = `Roll ${quantity} ${sides}-sided ${descriptor}`
  const customCoreDescription = `Roll ${quantity} Dice with the following sides: ${faces.join(', ')}`
  const arithmeticDescription = arithmetic === 'subtract' ? 'and Subtract the result' : ''

  return [
    faces.length ? customCoreDescription : coreDescription,
    ...modifierDescription,
    arithmeticDescription
  ].filter(Boolean)
}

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
  if (!parses(proposed)) {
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

function parses(notation: string): boolean {
  try {
    parse(notation)
    return true
  } catch {
    return false
  }
}
