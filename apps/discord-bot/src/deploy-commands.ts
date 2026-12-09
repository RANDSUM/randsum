#!/usr/bin/env node
import { registerCommands } from '@randsum/discord'
import { commands } from './commands/index.js'
import { config } from './utils/config.js'

// One bulk-overwrite PUT replaces the whole registry: one server with
// DISCORD_GUILD_ID (updates at once), else global.
console.warn(
  `Deploying ${String(commands.length)} commands ${config.guildId ? `to guild ${config.guildId}` : 'globally'}.`
)
try {
  const count = await registerCommands({
    applicationId: config.clientId,
    token: config.token,
    guildId: config.guildId,
    commands
  })
  console.warn(`Discord now has ${String(count)} application (/) commands.`)
} catch (error) {
  console.error('Error deploying commands:', error)
  process.exit(1)
}
