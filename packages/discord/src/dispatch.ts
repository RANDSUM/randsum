/**
 * One interaction in, one response out. A roll answers directly: it takes
 * well under Discord's three seconds and needs no follow-up. A command marked
 * `defer` answers "thinking" at once and edits its reply when its (async)
 * view is ready, through the interaction's own webhook token, so the kit still
 * holds no bot token. Everything else a bot needs (autocomplete, its own
 * buttons, subcommands, who ran it) goes through the same `Command` shape.
 */
import type {
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
  SlashCommandSubcommandsOnlyBuilder
} from '@discordjs/builders'
import { ContainerBuilder as Container, TextDisplayBuilder } from '@discordjs/builders'
import {
  ComponentType,
  InteractionResponseType,
  InteractionType,
  MessageFlags
} from 'discord-api-types/v10'
import type {
  APIAllowedMentions,
  APIApplicationCommandOptionChoice,
  APIInteraction,
  APIInteractionResponse,
  APIMessageComponentInteraction,
  APIMessageTopLevelComponent
} from 'discord-api-types/v10'
import type { CommandContext } from './options'
import { commandContext, contextFromInteraction, readCommandOptions } from './options'
import { decodeReroll, isRerollId } from './reroll'
import { clampContent, DEFAULT_FOOTER } from './view'

/** One top-level component: a builder (a container, usually) or its JSON. */
export type ViewItem = { toJSON(): APIMessageTopLevelComponent } | APIMessageTopLevelComponent

/** A reply: one container per pool, or any Components V2 a bot builds itself. */
export type RollView = readonly ViewItem[]

/** What a handler may return: now, or later. */
export type Awaitable<T> = T | Promise<T>

/** One autocomplete suggestion. */
export type Choice = APIApplicationCommandOptionChoice

export interface Command {
  readonly data:
    | SlashCommandBuilder
    | SlashCommandOptionsOnlyBuilder
    | SlashCommandSubcommandsOnlyBuilder
  /**
   * The whole of a command: its options in, its reply out. Read
   * `context.subcommand` for `/su roll` and the like. May be async; past a
   * second or two of work, set `defer`.
   */
  readonly buildView: (context: CommandContext) => Awaitable<RollView>
  /**
   * Answer "thinking" at once and edit in the view when it is ready, for work
   * that can outlast Discord's three seconds (a lookup, an API call).
   */
  readonly defer?: boolean
  /** Suggestions for the option being typed (`context.options.getFocused()`). Up to 25 are sent. */
  readonly autocomplete?: (context: CommandContext) => Awaitable<readonly Choice[]>
  /** Words for a thrown error, when the command can say more than the error's message. */
  readonly describeError?: (error: unknown, context: CommandContext) => string
  /**
   * A press on one of this command's own components (a select menu, a pager),
   * answered by editing the message in place. Return `undefined` for an id
   * that is not this command's. Rerolls never reach it: the kit serves them.
   */
  readonly handleComponent?: (
    customId: string,
    values: readonly string[],
    context: CommandContext
  ) => Awaitable<RollView | undefined>
}

/**
 * A command whose replies are built at once (every roll): callers, and tests,
 * can read its view directly. Any `SyncCommand` is a `Command`.
 */
export type SyncCommand<View extends RollView = RollView> = Omit<
  Command,
  'buildView' | 'handleComponent'
> & {
  readonly buildView: (context: CommandContext) => View
  readonly handleComponent?: (
    customId: string,
    values: readonly string[],
    context: CommandContext
  ) => View | undefined
}

export interface DispatchOptions {
  /** The attribution under an error. Default {@link DEFAULT_FOOTER}. */
  readonly footer?: string
  /** The accent of an error reply. Default a dark red no outcome uses. */
  readonly errorAccent?: number
  /** Told of every error a command throws, before the user sees the error reply. */
  readonly onError?: (error: unknown, context: CommandContext | undefined) => void
  /**
   * Keeps a deferred command's work alive after the response is sent: a
   * Worker's `ctx.waitUntil`. `createWorker` passes it; without it the work
   * still runs, but a runtime may stop it early.
   */
  readonly waitUntil?: (work: Promise<unknown>) => void
  /** The fetch a deferred reply is sent with. Default the global `fetch`. */
  readonly fetch?: (url: string, init: RequestInit) => Promise<Response>
}

/** Where a deferred reply is edited in. */
export const DISCORD_API = 'https://discord.com/api/v10'

/** A dark red that a failed roll's colour should never match: a crash is not a miss. */
export const ERROR_ACCENT = 0x992d22

/**
 * No reply pings anyone. A user's annotation lands in public text
 * (`1d20[@everyone]`), and Discord parses mentions there unless told not to.
 */
const NO_MENTIONS: APIAllowedMentions = { parse: [] }

/** Room for the heading and footer that share an error's budget. */
const ERROR_MESSAGE_LIMIT = 3500

/** The text of a thrown error, or a generic line. */
export function defaultErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unknown error occurred'
}

/** A view as the JSON Discord takes: builders built, JSON kept. */
export function viewComponents(view: RollView): APIMessageTopLevelComponent[] {
  return view.map(item => ('toJSON' in item ? item.toJSON() : item))
}

function viewResponse(view: RollView, hidden: boolean): APIInteractionResponse {
  return {
    type: InteractionResponseType.ChannelMessageWithSource,
    data: {
      flags: MessageFlags.IsComponentsV2 | (hidden ? MessageFlags.Ephemeral : 0),
      allowed_mentions: NO_MENTIONS,
      components: viewComponents(view)
    }
  }
}

/**
 * The last resort, from plain literals that cannot throw: what a transport
 * sends when building any other response failed.
 */
export function fallbackErrorResponse(options?: DispatchOptions): APIInteractionResponse {
  return {
    type: InteractionResponseType.ChannelMessageWithSource,
    data: {
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      allowed_mentions: NO_MENTIONS,
      components: [
        {
          type: ComponentType.Container,
          accent_color: options?.errorAccent ?? ERROR_ACCENT,
          components: [
            { type: ComponentType.TextDisplay, content: '## Something went wrong' },
            {
              type: ComponentType.TextDisplay,
              content: 'That reply could not be built. Try again with smaller inputs.'
            },
            { type: ComponentType.TextDisplay, content: `-# ${options?.footer ?? DEFAULT_FOOTER}` }
          ]
        }
      ]
    }
  }
}

/** An error, always only for the person who ran the command. */
export function errorResponse(message: string, options?: DispatchOptions): APIInteractionResponse {
  return {
    type: InteractionResponseType.ChannelMessageWithSource,
    data: {
      flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
      allowed_mentions: NO_MENTIONS,
      components: [
        new Container()
          .setAccentColor(options?.errorAccent ?? ERROR_ACCENT)
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent('## Something went wrong'),
            // The one text that is not ours: an error often quotes the input back.
            new TextDisplayBuilder().setContent(clampContent(message, ERROR_MESSAGE_LIMIT)),
            new TextDisplayBuilder().setContent(`-# ${options?.footer ?? DEFAULT_FOOTER}`)
          )
          .toJSON()
      ]
    }
  }
}

function failure(
  command: Command,
  error: unknown,
  context: CommandContext,
  options: DispatchOptions | undefined
): APIInteractionResponse {
  options?.onError?.(error, context)
  return errorResponse(
    command.describeError?.(error, context) ?? defaultErrorMessage(error),
    options
  )
}

async function run(
  command: Command,
  context: CommandContext,
  hidden: boolean,
  options: DispatchOptions | undefined
): Promise<APIInteractionResponse> {
  if (command.defer === true && context.interaction !== undefined) {
    const work = editOriginal(command, context, context.interaction, hidden, options)
    options?.waitUntil?.(work)
    return {
      type: InteractionResponseType.DeferredChannelMessageWithSource,
      data: { flags: hidden ? MessageFlags.Ephemeral : 0 }
    }
  }
  try {
    return viewResponse(await command.buildView(context), hidden)
  } catch (error) {
    return failure(command, error, context, options)
  }
}

/** Builds a deferred command's view and edits it into the "thinking" reply. */
async function editOriginal(
  command: Command,
  context: CommandContext,
  interaction: APIInteraction,
  hidden: boolean,
  options: DispatchOptions | undefined
): Promise<void> {
  const response = await (async (): Promise<APIInteractionResponse> => {
    try {
      return viewResponse(await command.buildView(context), hidden)
    } catch (error) {
      return failure(command, error, context, options)
    }
  })()
  const data = 'data' in response ? response.data : undefined
  const url = `${DISCORD_API}/webhooks/${interaction.application_id}/${interaction.token}/messages/@original`
  const send = options?.fetch ?? fetch
  try {
    await send(url, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data)
    })
  } catch (error) {
    options?.onError?.(error, context)
  }
}

/**
 * A reroll posts a new message rather than editing the old one: a Worker
 * cannot tell who pressed without spending the id's budget on a user id, and
 * an edit would let a bystander overwrite someone's roll.
 */
async function dispatchComponent(
  payload: APIMessageComponentInteraction,
  commands: ReadonlyMap<string, Command>,
  options: DispatchOptions | undefined
): Promise<APIInteractionResponse | undefined> {
  const customId = payload.data.custom_id
  const base = contextFromInteraction(payload, readCommandOptions(undefined))

  if (isRerollId(customId)) {
    const target = decodeReroll(customId)
    if (target === undefined) return undefined
    const command = commands.get(target.commandName)
    if (command === undefined) {
      return errorResponse(`\`/${target.commandName}\` is no longer available.`, options)
    }
    const context = commandContext(target.options, {
      ...base,
      subcommand: target.subcommand,
      subcommandGroup: target.subcommandGroup
    })
    return run(command, context, target.hidden, options)
  }

  const values = 'values' in payload.data ? payload.data.values : []
  for (const command of commands.values()) {
    if (command.handleComponent === undefined) continue
    try {
      const view = await command.handleComponent(customId, values, base)
      if (view !== undefined) {
        return {
          type: InteractionResponseType.UpdateMessage,
          data: {
            // An edit keeps the V2 flag: it cannot be removed once set.
            flags: MessageFlags.IsComponentsV2,
            allowed_mentions: NO_MENTIONS,
            components: viewComponents(view)
          }
        }
      }
    } catch (error) {
      return failure(command, error, base, options)
    }
  }
  return undefined
}

/** Up to 25 suggestions; an error or a command without autocomplete sends none. */
async function dispatchAutocomplete(
  command: Command | undefined,
  context: CommandContext,
  options: DispatchOptions | undefined
): Promise<APIInteractionResponse> {
  const choices = await (async (): Promise<readonly Choice[]> => {
    if (command?.autocomplete === undefined) return []
    try {
      return await command.autocomplete(context)
    } catch (error) {
      options?.onError?.(error, context)
      return []
    }
  })()
  return {
    type: InteractionResponseType.ApplicationCommandAutocompleteResult,
    data: { choices: choices.slice(0, 25) }
  }
}

/**
 * The response for one interaction, or `undefined` for a type the kit does
 * not handle, so the transport picks the HTTP status. A command's `hidden`
 * boolean option, when it has one, makes its reply ephemeral.
 */
export async function dispatchInteraction(
  payload: APIInteraction,
  commands: ReadonlyMap<string, Command>,
  options?: DispatchOptions
): Promise<APIInteractionResponse | undefined> {
  if (payload.type === InteractionType.Ping) return { type: InteractionResponseType.Pong }
  if (payload.type === InteractionType.MessageComponent) {
    return dispatchComponent(payload, commands, options)
  }
  if (
    payload.type !== InteractionType.ApplicationCommand &&
    payload.type !== InteractionType.ApplicationCommandAutocomplete
  ) {
    return undefined
  }

  const { name } = payload.data
  const command = commands.get(name)
  const context = contextFromInteraction(
    payload,
    readCommandOptions('options' in payload.data ? payload.data.options : undefined)
  )
  if (payload.type === InteractionType.ApplicationCommandAutocomplete) {
    return dispatchAutocomplete(command, context, options)
  }
  if (command === undefined) {
    return errorResponse(`Unknown command: \`/${name}\`. It may have been removed.`, options)
  }
  return run(command, context, context.options.getBoolean('hidden') ?? false, options)
}

/** Commands by name, as `dispatchInteraction` takes them. */
export function commandMap(commands: readonly Command[]): ReadonlyMap<string, Command> {
  return new Map(commands.map(command => [command.data.name, command]))
}
