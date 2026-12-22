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

/**
 * What to log for a fault: an object, so Workers Logs gives each part its own
 * field to search. Logged bare, an error can show up there as stack frames only.
 */
export function faultRecord(error: unknown): Readonly<Record<string, unknown>> {
  if (!(error instanceof Error)) return { message: String(error) }
  const { name, message, stack, cause } = error
  return {
    name,
    message,
    code: errorCode(error),
    cause: cause instanceof Error ? `${cause.name}: ${cause.message}` : cause,
    stack
  }
}
