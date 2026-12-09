// A command is the kit's: its slash command data, its view, and optionally
// its own error words and component handler. Every command here rolls, so its
// view is built at once (the kit's SyncCommand).
import type { SyncCommand } from '@randsum/discord'
import type { ContainerBuilder } from './utils/builders.js'

/** One container per pool. */
export type RollView = readonly ContainerBuilder[]

export type Command = SyncCommand<RollView>
