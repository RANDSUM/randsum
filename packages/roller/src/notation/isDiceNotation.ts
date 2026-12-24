import { NotationParseError } from '../errors'
import { isDiceNotation, validateNotation } from '../core/notation'
import type { DiceNotation } from './types'
import { suggestNotationFix } from './suggestions'

/**
 * Type guard that checks if a value is valid dice notation: notation `roll()`
 * accepts, by the same parser and checks.
 *
 * @param argument - Value to check
 * @returns True if argument is valid dice notation, false otherwise
 *
 * @example
 * ```ts
 * if (isDiceNotation("4d6L")) {
 *   // TypeScript knows this is DiceNotation here
 * }
 * ```
 */
export { isDiceNotation }

/**
 * Validates a string as DiceNotation, throwing if invalid.
 *
 * @param input - String to validate
 * @returns The input narrowed to DiceNotation
 * @throws NotationParseError with the reason, its position and a suggested fix when one is known
 */
export function notation(input: string): DiceNotation {
  const result = validateNotation(input)
  if (result.valid) return input as DiceNotation
  const prefix = `Invalid notation "${input}": `
  const { message, position } = result.error
  const reason = message.startsWith(prefix) ? message.slice(prefix.length) : message
  throw new NotationParseError(
    input,
    reason,
    suggestNotationFix(input),
    position !== undefined ? { notation: input, position } : { notation: input }
  )
}
