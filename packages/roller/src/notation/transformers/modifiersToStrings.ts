import type { ModifierOptions } from '../types'
import { modifiersInOrder } from '../definitions'

/**
 * Convert modifier options to a notation string suffix.
 * Uses schema-only iteration (no behavior code imported).
 */
export function modifiersToNotation(modifiers: ModifierOptions | undefined): string {
  if (!modifiers) return ''

  // Arithmetic is written last (RDN 6.9); only Sort can sit after it in the run
  // order, and Sort changes no total, so moving it ahead changes nothing.
  const ordered = modifiersInOrder(modifiers)
  const parts = [
    ...ordered.filter(schema => schema.category !== 'Scale'),
    ...ordered.filter(schema => schema.category === 'Scale')
  ]
    .map(schema => schema.toNotation(modifiers[schema.name]))
    .filter((notation): notation is string => typeof notation === 'string')

  // Order is meaning, so every part keeps its place, and a part that would fuse
  // with the next is spelled so it cannot. A bare `!` before another `!` form or
  // `S{` would read back as `!!`, `!s{` and the like, so it is written `x`,
  // Foundry's spelling of the same explosion (RDN 8.9). A bare `K` before `L`,
  // `H` or `ms{` would read as `KL`, `KH` or `KM`, so it takes its count.
  return parts
    .map((part, i) => {
      const next = parts[i + 1] ?? ''
      if (part === '!' && /^(?:!|s\{)/i.test(next)) return 'x'
      if (part === 'K' && /^[lhm]/i.test(next)) return 'K1'
      return part
    })
    .join('')
}

/**
 * Convert modifier options to an array of human-readable description strings.
 * Uses schema-only iteration (no behavior code imported).
 */
export function modifiersToDescription(modifiers: ModifierOptions | undefined): string[] {
  if (!modifiers) return []

  return modifiersInOrder(modifiers)
    .flatMap(schema => schema.toDescription(modifiers[schema.name]))
    .filter((desc): desc is string => typeof desc === 'string' && desc.length > 0)
}
