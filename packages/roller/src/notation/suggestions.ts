import { validateNotation } from './validateNotation'

/** Braced conditions and bracketed labels hold the caller's own text. */
const PROTECTED = /(\{[^{}]*\}|\[[^[\]]*\])/

/** Spellings from other dice tools, and what RANDSUM writes for them. */
const TRANSLATIONS: readonly (readonly [RegExp, string])[] = [
  // Drop: dl1, dh2. The count is implied for one die.
  [/dl1(?!\d)|dl(?!\d)/gi, 'L'],
  [/dh1(?!\d)|dh(?!\d)/gi, 'H'],
  [/dl(?=\d)/gi, 'L'],
  [/dh(?=\d)/gi, 'H'],
  // Keep highest: kh3
  [/kh/gi, 'K'],
  // Reroll and explode conditions without their braces: r1, r<2, ro<=2, !>5
  [/r(<=|>=|<|>|=)?(\d+)/gi, 'R{$1$2}'],
  [/ro(<=|>=|<|>|=)?(\d+)/gi, 'ro{$1$2}'],
  [/!(<=|>=|<|>|=)(\d+)/g, '!{$1$2}'],
  // A sign with nothing after it: 1d20+
  [/[+-]$/, ''],
  // Count successes: 5d10>=7, 5d10cs>=7. Only right after the dice: 1d20+5>=15
  // checks the total, which a count of dice does not.
  [/^(\d*d\d+)(?:cs)?>=(\d+)$/i, '$1S{$2}']
]

/**
 * A die everyone owns, written without its `d`: 46 is 4d6, 220 is 2d20. Not when
 * the roll has a die already, where the number is a plain one: 14 + 1d6.
 */
const MISSING_SEPARATOR = /^([1-9]\d*?)(100|20|12|10|8|6|4)(?![\d.])(?!.*[dgz][\d%f{])/i

function translate(text: string): string {
  return TRANSLATIONS.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    text.replace(/\s+/g, '')
  )
}

function repair(notation: string): string {
  return notation
    .split(PROTECTED)
    .map((part, index) => (index % 2 === 1 ? part : translate(part)))
    .join('')
}

/**
 * Suggests a corrected spelling of invalid notation.
 *
 * A suggestion is always valid notation that differs from the input and keeps
 * every part of the roll. When no such spelling is known there is none, rather
 * than a guess that rolls something else.
 *
 * @param notation - Invalid notation to check
 * @returns Suggested correction, or undefined if no suggestion
 */
export function suggestNotationFix(notation: string): string | undefined {
  const trimmed = notation.trim()
  if (validateNotation(trimmed).valid) return undefined

  const repaired = repair(trimmed)
  return [repaired, repaired.replace(MISSING_SEPARATOR, '$1d$2')].find(
    candidate => candidate !== trimmed && validateNotation(candidate).valid
  )
}
