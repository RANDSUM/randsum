import { describe, expect, test } from 'bun:test'
import { ContainerBuilder, SlashCommandBuilder } from '@discordjs/builders'
import { InteractionResponseType, InteractionType } from 'discord-api-types/v10'
import type { Command } from '../src/dispatch'
import { createWorker } from '../src/worker'
import { makeSigner } from './helpers/sign'

const ping: Command = {
  data: new SlashCommandBuilder().setName('ping').setDescription('Pong'),
  buildView: () => [new ContainerBuilder().setAccentColor(1)]
}

const boom: Command = {
  data: new SlashCommandBuilder().setName('boom').setDescription('Throws'),
  buildView: () => {
    throw new Error('Too many dice')
  }
}

const command = (name: string): string =>
  JSON.stringify({
    type: InteractionType.ApplicationCommand,
    data: { name },
    user: { username: 'a' }
  })

describe('createWorker', async () => {
  const signer = await makeSigner()
  const env = { DISCORD_PUBLIC_KEY: signer.publicKey }
  const worker = createWorker({ commands: [ping, boom], footer: 'Test bot' })

  test("answers Discord's ping", async () => {
    const response = await worker.fetch(await signer.sign('{"type":1}'), env)
    expect(await response.json()).toEqual({ type: InteractionResponseType.Pong })
  })

  test('rejects a bad signature with a 401', async () => {
    const request = await signer.sign('{"type":1}')
    const forged = new Request(request, { body: '{"type":2}' })
    expect((await worker.fetch(forged, env)).status).toBe(401)
  })

  test('dispatches a command', async () => {
    const response = await worker.fetch(await signer.sign(command('ping')), env)
    expect(await response.json()).toMatchObject({
      type: InteractionResponseType.ChannelMessageWithSource
    })
  })

  test("turns a command's throw into an error reply with the bot's footer", async () => {
    const response = await worker.fetch(await signer.sign(command('boom')), env)
    const text = JSON.stringify(await response.json())
    expect(text).toContain('Too many dice')
    expect(text).toContain('-# Test bot')
  })

  test('says whether it is configured', async () => {
    const health = new Request('https://bot.example/health')
    expect((await worker.fetch(health, env)).status).toBe(200)
    expect((await worker.fetch(health, { DISCORD_PUBLIC_KEY: '' })).status).toBe(503)
  })

  test('refuses other methods', async () => {
    const request = new Request('https://bot.example/', { method: 'PUT' })
    expect((await worker.fetch(request, env)).status).toBe(405)
  })
})

describe('createWorker fallback', async () => {
  const signer = await makeSigner()
  const env = { DISCORD_PUBLIC_KEY: signer.publicKey }
  const worker = createWorker({
    commands: [ping],
    interactionsPath: '/interactions',
    fallback: request => new Response(`own ${new URL(request.url).pathname}`)
  })

  test("hands the bot's own paths to its fallback", async () => {
    const relay = new Request('https://bot.example/relay', { method: 'POST', body: '{}' })
    expect(await (await worker.fetch(relay, env)).text()).toBe('own /relay')
    expect(await (await worker.fetch(new Request('https://bot.example/'), env)).text()).toBe(
      'own /'
    )
  })

  test('still serves interactions and health', async () => {
    const signed = await signer.sign('{"type":1}')
    const atPath = new Request('https://bot.example/interactions', {
      method: 'POST',
      headers: signed.headers,
      body: await signed.text()
    })
    expect(await (await worker.fetch(atPath, env)).json()).toEqual({
      type: InteractionResponseType.Pong
    })
    const health = new Request('https://bot.example/health')
    expect((await worker.fetch(health, env)).status).toBe(200)
  })
})
