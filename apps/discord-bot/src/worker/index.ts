/**
 * Cloudflare Worker entry point: Discord HTTP interactions, served by the
 * @randsum/discord kit. Discord's Interactions Endpoint URL points here
 * (bot.randsum.dev); there is no gateway process.
 */
import { createWorker } from '@randsum/discord'
import type { BotWorker } from '@randsum/discord'
import { commands } from '../commands/index.js'
import { DISPATCH_OPTIONS } from './dispatch.js'

const worker: BotWorker = createWorker({ commands, ...DISPATCH_OPTIONS })

export default worker
