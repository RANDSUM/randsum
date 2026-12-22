/**
 * This bot's dispatch: the kit's, with the bot's footer and error accent.
 * Pure, so the tests drive it with payloads and no Worker.
 */
import { dispatchInteraction as kitDispatch } from '@randsum/discord'
import type { Command, DispatchOptions } from '@randsum/discord'
import { ERROR_CODES } from '@randsum/roller/errors'
import type { APIInteraction, APIInteractionResponse } from '../utils/builders.js'
import { FOOTER_ATTRIBUTION } from '../utils/constants.js'
import { ERROR } from '../utils/palette.js'

/** What a user can cause by typing something wrong. Everything else is a fault worth a log line. */
const USER_CODES: ReadonlySet<unknown> = new Set([...Object.values(ERROR_CODES), 'NO_TABLE_MATCH'])

function logFault(error: unknown): void {
  if (error instanceof Error && 'code' in error && USER_CODES.has(error.code)) return
  // An object, so Workers Logs gives each part its own field. Logged bare, an
  // error can show up there as stack frames only.
  console.error(
    error instanceof Error
      ? { name: error.name, message: error.message, stack: error.stack }
      : { message: String(error) }
  )
}

export const DISPATCH_OPTIONS: DispatchOptions = {
  footer: FOOTER_ATTRIBUTION,
  errorAccent: ERROR,
  onError: logFault
}

export function dispatchInteraction(
  payload: APIInteraction,
  commands: ReadonlyMap<string, Command>
): Promise<APIInteractionResponse | undefined> {
  return kitDispatch(payload, commands, DISPATCH_OPTIONS)
}
