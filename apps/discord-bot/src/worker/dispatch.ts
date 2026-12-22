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
  console.error(error)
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
