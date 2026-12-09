// Register the slash commands with Discord. Run after a deploy that changes them:
//   DISCORD_APPLICATION_ID=… DISCORD_TOKEN=… bun run register
// Add DISCORD_GUILD_ID to register on one server, where changes show at once.
import { registerCommands } from '@randsum/discord'
import { commands } from './bot'

const applicationId = process.env['DISCORD_APPLICATION_ID']
const token = process.env['DISCORD_TOKEN']
if (!applicationId || !token) {
  console.error('Set DISCORD_APPLICATION_ID and DISCORD_TOKEN.')
  process.exit(1)
}

const count = await registerCommands({
  applicationId,
  token,
  guildId: process.env['DISCORD_GUILD_ID'],
  commands
})
console.warn(`Registered ${String(count)} commands.`)
