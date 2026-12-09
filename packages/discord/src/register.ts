/**
 * Register slash commands with Discord: one bulk-overwrite PUT, from a deploy
 * step or a script, never from the Worker.
 *
 *   await registerCommands({ applicationId, token, commands })
 *
 * With `guildId` the commands go to one server, where they update at once;
 * without it they are global.
 */
import { RandsumError } from '@randsum/roller/errors'
import type { Command } from './dispatch'

const API = 'https://discord.com/api/v10'

export interface RegisterOptions {
  readonly applicationId: string
  /** The bot token (`Bot …` auth). */
  readonly token: string
  readonly commands: readonly Pick<Command, 'data'>[]
  readonly guildId?: string | undefined
  /** For tests, or a runtime with its own fetch. */
  readonly fetch?: typeof fetch
}

/** Discord refused a registration. `code` is `DISCORD_<status>`; the message is Discord's own. */
export class DiscordApiError extends RandsumError {
  // Minified builds rename the class; keep DiscordApiError.name readable.
  static {
    Object.defineProperty(this, 'name', { value: 'DiscordApiError' })
  }

  public readonly status: number

  constructor(status: number, body: string) {
    super(`Discord API ${String(status)}: ${body}`, `DISCORD_${String(status)}`)
    this.name = 'DiscordApiError'
    this.status = status
  }
}

/** Registers the commands and resolves to how many Discord now has. */
export async function registerCommands(options: RegisterOptions): Promise<number> {
  const route =
    options.guildId === undefined || options.guildId === ''
      ? `/applications/${options.applicationId}/commands`
      : `/applications/${options.applicationId}/guilds/${options.guildId}/commands`
  const send = options.fetch ?? fetch
  const response = await send(`${API}${route}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bot ${options.token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'DiscordBot (https://randsum.dev, 1)'
    },
    body: JSON.stringify(options.commands.map(command => command.data.toJSON()))
  })
  if (!response.ok) {
    throw new DiscordApiError(response.status, await response.text())
  }
  const data: unknown = await response.json()
  return Array.isArray(data) ? data.length : 0
}
