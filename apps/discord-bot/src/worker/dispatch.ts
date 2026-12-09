/**
 * This bot's dispatch: the kit's, with the bot's footer and error accent.
 * Pure, so the tests drive it with payloads and no Worker.
 */
import { dispatchInteraction as kitDispatch } from '@randsum/discord'
import type { Command, DispatchOptions } from '@randsum/discord'
import type { APIInteraction, APIInteractionResponse } from '../utils/builders.js'
import { FOOTER_ATTRIBUTION } from '../utils/constants.js'
import { ERROR } from '../utils/palette.js'

export const DISPATCH_OPTIONS: DispatchOptions = { footer: FOOTER_ATTRIBUTION, errorAccent: ERROR }

export function dispatchInteraction(
  payload: APIInteraction,
  commands: ReadonlyMap<string, Command>
): Promise<APIInteractionResponse | undefined> {
  return kitDispatch(payload, commands, DISPATCH_OPTIONS)
}
