import { NotationParseError } from '../errors'
import type { Span } from './ast'

/** The reference implementation's limits (Section 11.5), the only copy. */
export const LIMITS: {
  readonly quantity: number
  readonly sides: number
  readonly repeat: number
  readonly dice: number
} = {
  quantity: 10_000,
  sides: 1_000_000,
  repeat: 1000,
  /** Dice across every die expression, every evaluation of a repeat and every argument of `roll()`. */
  dice: 1_000_000
}

/** Rejects notation the spec forbids; each reason cites the section that sets the rule. */
export function reject(notation: string, reason: string, span?: Span): never {
  throw new NotationParseError(
    notation,
    reason,
    undefined,
    span === undefined ? { notation } : { notation, position: span.start }
  )
}
