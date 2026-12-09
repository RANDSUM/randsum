import { describe, expect, test } from 'bun:test'
import { ContainerBuilder, SlashCommandBuilder, TextDisplayBuilder } from '@discordjs/builders'
import { ComponentType, InteractionResponseType, InteractionType } from 'discord-api-types/v10'
import type { APIInteraction } from 'discord-api-types/v10'
import type { Command } from '../src/dispatch'
import { commandMap, DISCORD_API, dispatchInteraction } from '../src/dispatch'
import { encodeReroll } from '../src/reroll'

const text = (content: string): ContainerBuilder =>
  new ContainerBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(content))

const as = (payload: unknown): APIInteraction => payload as APIInteraction

const user = { id: '42', username: 'pilot', global_name: 'Pilot' }

/** `/su roll table:…` and `/su sheet`, as Discord nests subcommands. */
const su: Command = {
  data: new SlashCommandBuilder()
    .setName('su')
    .setDescription('Salvage Union')
    .addSubcommand(sub =>
      sub
        .setName('roll')
        .setDescription('Roll a table')
        .addStringOption(o => o.setName('table').setDescription('Table').setAutocomplete(true))
    ),
  buildView: async ({ subcommand, options, user: who, guildId }) => [
    text(`${subcommand ?? '-'} ${options.getString('table') ?? '-'} ${who.id} ${guildId ?? 'dm'}`)
  ],
  autocomplete: ({ options }) => {
    const typed = options.getFocused()?.value ?? ''
    return Array.from({ length: 30 }, (_, i) => ({ name: `${typed}${i}`, value: `${typed}${i}` }))
  },
  handleComponent: async (customId, values, { user: who }) =>
    customId.startsWith('su:page:') ? [text(`page ${values.join(',')} for ${who.id}`)] : undefined
}

const commands = commandMap([su])

function components(response: unknown): string {
  return JSON.stringify(response)
}

describe('dispatchInteraction', () => {
  test('reads a subcommand, its options and who ran it', async () => {
    const response = await dispatchInteraction(
      as({
        type: InteractionType.ApplicationCommand,
        guild_id: 'g1',
        member: { user },
        data: {
          name: 'su',
          options: [
            { type: 1, name: 'roll', options: [{ type: 3, name: 'table', value: 'Morale' }] }
          ]
        }
      }),
      commands
    )
    expect(response?.type).toBe(InteractionResponseType.ChannelMessageWithSource)
    expect(components(response)).toContain('roll Morale 42 g1')
  })

  test('answers autocomplete with at most 25 choices for the focused option', async () => {
    const response = await dispatchInteraction(
      as({
        type: InteractionType.ApplicationCommandAutocomplete,
        user,
        data: {
          name: 'su',
          options: [
            {
              type: 1,
              name: 'roll',
              options: [{ type: 3, name: 'table', value: 'Mo', focused: true }]
            }
          ]
        }
      }),
      commands
    )
    expect(response?.type).toBe(InteractionResponseType.ApplicationCommandAutocompleteResult)
    const choices =
      response !== undefined && 'data' in response
        ? (response.data as { choices: { name: string }[] }).choices
        : []
    expect(choices).toHaveLength(25)
    expect(choices[0]?.name).toBe('Mo0')
  })

  test('an autocomplete that throws sends no choices and reports the error', async () => {
    const errors: unknown[] = []
    const broken: Command = { ...su, autocomplete: () => Promise.reject(new Error('down')) }
    const response = await dispatchInteraction(
      as({ type: InteractionType.ApplicationCommandAutocomplete, user, data: { name: 'su' } }),
      commandMap([broken]),
      { onError: error => errors.push(error) }
    )
    expect(components(response)).toContain('"choices":[]')
    expect(errors).toHaveLength(1)
  })

  test("routes a command's own component, with who pressed it", async () => {
    const response = await dispatchInteraction(
      as({
        type: InteractionType.MessageComponent,
        user,
        data: { custom_id: 'su:page:2', component_type: ComponentType.StringSelect, values: ['3'] }
      }),
      commands
    )
    expect(response?.type).toBe(InteractionResponseType.UpdateMessage)
    expect(components(response)).toContain('page 3 for 42')
  })

  test('a reroll keeps the subcommand', async () => {
    const id = encodeReroll('su roll', { table: 'Retreat' }) ?? ''
    const response = await dispatchInteraction(
      as({
        type: InteractionType.MessageComponent,
        user,
        data: { custom_id: id, component_type: 2 }
      }),
      commands
    )
    expect(components(response)).toContain('roll Retreat 42 dm')
  })

  test('accepts raw component JSON as well as builders', async () => {
    const raw: Command = {
      data: new SlashCommandBuilder().setName('raw').setDescription('Raw'),
      buildView: () => [{ type: ComponentType.TextDisplay, content: 'plain JSON' }]
    }
    const response = await dispatchInteraction(
      as({ type: InteractionType.ApplicationCommand, user, data: { name: 'raw' } }),
      commandMap([raw])
    )
    expect(components(response)).toContain('plain JSON')
  })

  test('a deferred command answers at once, then edits its reply in', async () => {
    const sent: { url: string; init: RequestInit }[] = []
    const work: Promise<unknown>[] = []
    const slow: Command = {
      data: new SlashCommandBuilder().setName('slow').setDescription('Slow'),
      defer: true,
      buildView: async () => [text('done')]
    }
    const response = await dispatchInteraction(
      as({
        type: InteractionType.ApplicationCommand,
        application_id: 'app',
        token: 'tok',
        user,
        data: { name: 'slow', options: [{ type: 5, name: 'hidden', value: true }] }
      }),
      commandMap([slow]),
      {
        waitUntil: promise => work.push(promise),
        fetch: (url, init) => {
          sent.push({ url, init })
          return Promise.resolve(new Response(null, { status: 200 }))
        }
      }
    )
    expect(response).toEqual({
      type: InteractionResponseType.DeferredChannelMessageWithSource,
      data: { flags: 64 }
    })
    await Promise.all(work)
    expect(sent[0]?.url).toBe(`${DISCORD_API}/webhooks/app/tok/messages/@original`)
    expect(sent[0]?.init.method).toBe('PATCH')
    expect(String(sent[0]?.init.body)).toContain('done')
  })

  test('a deferred command that throws edits in the error and reports it', async () => {
    const sent: string[] = []
    const errors: unknown[] = []
    const work: Promise<unknown>[] = []
    const failing: Command = {
      data: new SlashCommandBuilder().setName('fail').setDescription('Fails'),
      defer: true,
      buildView: () => Promise.reject(new Error('lookup failed'))
    }
    await dispatchInteraction(
      as({
        type: InteractionType.ApplicationCommand,
        application_id: 'a',
        token: 't',
        user,
        data: { name: 'fail' }
      }),
      commandMap([failing]),
      {
        onError: error => errors.push(error),
        waitUntil: promise => work.push(promise),
        fetch: (_url, init) => {
          sent.push(String(init.body))
          return Promise.resolve(new Response(null))
        }
      }
    )
    await Promise.all(work)
    expect(sent[0]).toContain('lookup failed')
    expect(errors).toHaveLength(1)
  })
})
