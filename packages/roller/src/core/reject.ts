import { NotationParseError } from '../errors'
import type { Span } from './ast'

/** The reference limit on a die's sides (Section 11.5). */
export const MAX_SIDES = 1_000_000

/** Rejects notation the spec forbids; each reason cites the section that sets the rule. */
export function reject(notation: string, reason: string, span?: Span): never {
  throw new NotationParseError(
    notation,
    reason,
    undefined,
    span === undefined ? { notation } : { notation, position: span.start }
  )
}
