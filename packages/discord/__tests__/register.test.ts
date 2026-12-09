import { describe, expect, test } from 'bun:test'
import { SlashCommandBuilder } from '@discordjs/builders'
import { RandsumError } from '@randsum/roller/errors'
import { DiscordApiError, registerCommands } from '../src/register'

const commands = [{ data: new SlashCommandBuilder().setName('roll').setDescription('Roll dice') }]

function recorder(status = 200): {
  calls: { url: string; init: RequestInit | undefined }[]
  fetch: typeof fetch
} {
  const calls: { url: string; init: RequestInit | undefined }[] = []
  const fake = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    calls.push({ url: String(input), init })
    return new Response(status === 200 ? '[{}]' : 'nope', { status })
  }
  return { calls, fetch: Object.assign(fake, { preconnect: fetch.preconnect }) }
}

describe('registerCommands', () => {
  test('overwrites the global commands', async () => {
    const { calls, fetch } = recorder()
    const count = await registerCommands({ applicationId: '1', token: 't', commands, fetch })
    expect(count).toBe(1)
    expect(calls[0]?.url).toBe('https://discord.com/api/v10/applications/1/commands')
    expect(calls[0]?.init?.method).toBe('PUT')
    expect(JSON.parse(String(calls[0]?.init?.body))).toMatchObject([{ name: 'roll' }])
  })

  test('targets one server with a guild id', async () => {
    const { calls, fetch } = recorder()
    await registerCommands({ applicationId: '1', token: 't', guildId: '9', commands, fetch })
    expect(calls[0]?.url).toBe('https://discord.com/api/v10/applications/1/guilds/9/commands')
  })

  test("throws Discord's error", async () => {
    const { fetch } = recorder(401)
    const error = await registerCommands({ applicationId: '1', token: 't', commands, fetch }).catch(
      (e: unknown) => e
    )
    expect(error).toBeInstanceOf(DiscordApiError)
    expect(error).toBeInstanceOf(RandsumError)
    expect(error).toMatchObject({
      status: 401,
      code: 'DISCORD_401',
      message: 'Discord API 401: nope'
    })
  })
})
