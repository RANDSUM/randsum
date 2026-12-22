import { ERROR_CODES } from '@randsum/roller/errors'

const CALLER_CODES: ReadonlySet<string> = new Set([
  ...Object.values(ERROR_CODES),
  'NO_TABLE_MATCH',
  'INVALID_INPUT_TYPE'
])

/**
 * A thrown error's RANDSUM code. Read from the property, not the class: a
 * bundle can hold its own copy of `RandsumError`, which `instanceof` misses.
 */
export function errorCode(error: unknown): string | undefined {
  return error instanceof Error && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined
}

/** Whether an error is the caller's to fix, so nothing to log: bad notation, too many dice, a wrong name. */
export function isCallerError(error: unknown): boolean {
  return CALLER_CODES.has(errorCode(error) ?? '')
}
