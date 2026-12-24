// An options object's modifiers as notation and as a description, each key in
// the words of its module (src/core/modifiers).
import type { ModifierOptions } from '../notation/types'
import { TEXT } from './modifiers'
import type { OptionText } from './modifiers/types'

const AFTER_POOL: ReadonlySet<string> = new Set(['Scale', 'Reinterpret', 'Order'])

type Entry = { readonly key: keyof ModifierOptions; readonly text: OptionText<unknown> }

/** The keys set, in the order they run: the object's order, pool modifiers first (RDN 6.3). */
function inOrder(modifiers: ModifierOptions): Entry[] {
  const set = (Object.keys(modifiers) as (keyof ModifierOptions)[]).flatMap(key => {
    const text = TEXT[key] as OptionText<unknown> | undefined
    return text !== undefined && modifiers[key] !== undefined ? [{ key, text }] : []
  })
  return [
    ...set.filter(e => !AFTER_POOL.has(e.text.category)),
    ...set.filter(e => AFTER_POOL.has(e.text.category))
  ]
}

/** Converts modifier options to notation (`{ drop: { lowest: 1 }, plus: 2 }` is `L+2`). */
export function modifiersToNotation(modifiers: ModifierOptions | undefined): string {
  if (!modifiers) return ''
  // Arithmetic is written last (RDN 6.9); only Sort can sit after it in the run
  // order, and Sort changes no total, so moving it ahead changes nothing.
  const ordered = inOrder(modifiers)
  const parts = [
    ...ordered.filter(e => e.text.category !== 'Scale'),
    ...ordered.filter(e => e.text.category === 'Scale')
  ]
    .map(e => e.text.notation(modifiers[e.key]))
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

/** Converts modifier options to human-readable descriptions, one or more per key. */
export function modifiersToDescription(modifiers: ModifierOptions | undefined): string[] {
  if (!modifiers) return []
  return inOrder(modifiers)
    .flatMap(e => e.text.describe(modifiers[e.key]))
    .filter(desc => desc.length > 0)
}
