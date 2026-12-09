/**
 * This bot's replies: the kit's renderer with the bot's own attribution.
 */
import type { ContainerBuilder } from '@discordjs/builders'
import { rollContainer as kitRollContainer } from '@randsum/discord'
import type { RollContainerOptions } from '@randsum/discord'
import { FOOTER_ATTRIBUTION } from '../../utils/constants.js'

/** One reply container, ending in this bot's footer. */
export function rollContainer(options: RollContainerOptions): ContainerBuilder {
  return kitRollContainer({ footer: FOOTER_ATTRIBUTION, ...options })
}
