// A die expression's object form as notation and as descriptions, for roll records.
import type {
  DiceNotation,
  ParsedDieType,
  ParsedNotationOptions,
  RollOptions
} from '../notation/types'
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
  return `Roll ${quantity} geometric ${sides}-sided ${quantity === 1 ? 'die' : 'dice'}`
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
  const dice = quantity === 1 ? 'die' : 'dice'
  switch (special.dieType) {
    case 'fate':
      return `Roll ${quantity} Fate ${dice}${special.fateVariant === 2 ? ' from -2 to 2' : ''}`
    case 'zeroBias':
      return `Roll ${quantity} ${sides}-sided ${dice} from 0 to ${sides - 1}`
    case 'coin':
      return `Flip ${quantity} ${quantity === 1 ? 'coin' : 'coins'}`
    case 'custom':
      return `Roll ${quantity} ${dice} with faces ${(special.customFaces ?? []).join(', ')}`
    case 'draw':
      return `Draw ${quantity} ${quantity === 1 ? 'value' : 'values'} from 1 to ${sides} without replacement`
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
  const customCoreDescription = `Roll ${quantity} ${descriptor} with faces ${faces.join(', ')}`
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
