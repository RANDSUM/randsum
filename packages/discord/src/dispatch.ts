/**
 * One interaction in, one response out. Pure: no network and no runtime, so
 * it runs the same in a Worker, a Node server and a test.
 *
 * It answers directly instead of deferring: a roll takes well under Discord's
 * three seconds, and a direct answer needs no follow-up webhook or token.
 */
import type {
  ContainerBuilder,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder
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
  APIInteraction,
  APIInteractionResponse,
  APIMessageComponentInteraction
} from 'discord-api-types/v10'
import type { CommandContext } from './options'
import { optionsFromPayload } from './options'
import { decodeReroll, isRerollId } from './reroll'
import { clampContent, DEFAULT_FOOTER } from './view'

/** A reply: one container per pool. */
export type RollView = readonly ContainerBuilder[]

export interface Command {
  readonly data: SlashCommandBuilder | SlashCommandOptionsOnlyBuilder
  /** The whole of a command: its options in, its containers out. */
  readonly buildView: (context: CommandContext) => RollView
  /** Words for a thrown error, when the command can say more than the error's message. */
  readonly describeError?: (error: unknown, context: CommandContext) => string
  /**
   * A press on one of this command's own components (a select menu, a pager),
   * answered by editing the message in place. Return `undefined` for an id
   * that is not this command's. Rerolls never reach it: the kit serves them.
   */
  readonly handleComponent?: (customId: string, values: readonly string[]) => RollView | undefined
}

export interface DispatchOptions {
  /** The attribution under an error. Default {@link DEFAULT_FOOTER}. */
  readonly footer?: string
  /** The accent of an error reply. Default a dark red no outcome uses. */
  readonly errorAccent?: number
}

/** A dark red that a failed roll's colour should never match: a crash is not a miss. */
export const ERROR_ACCENT = 0x992d22

/**
 * No reply pings anyone. A user's annotation lands in public text
 * (`1d20[@everyone]`), and Discord parses mentions there unless told not to.
 */
const NO_MENTIONS: APIAllowedMentions = { parse: [] }

/** Room for the heading and footer that share an error's budget. */
const ERROR_MESSAGE_LIMIT = 3500

function displayName(payload: APIInteraction): string {
  const user = payload.member?.user ?? payload.user
  return user?.global_name ?? user?.username ?? 'Adventurer'
}

/** The text of a thrown error, or a generic line. */
export function defaultErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unknown error occurred'
}

function viewResponse(view: RollView, hidden: boolean): APIInteractionResponse {
  return {
    type: InteractionResponseType.ChannelMessageWithSource,
    data: {
      flags: MessageFlags.IsComponentsV2 | (hidden ? MessageFlags.Ephemeral : 0),
      allowed_mentions: NO_MENTIONS,
      components: view.map(container => container.toJSON())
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

function run(
  command: Command,
  context: CommandContext,
  hidden: boolean,
  options: DispatchOptions | undefined
): APIInteractionResponse {
  try {
    return viewResponse(command.buildView(context), hidden)
  } catch (error) {
    return errorResponse(
      command.describeError?.(error, context) ?? defaultErrorMessage(error),
      options
    )
  }
}

/**
 * A reroll posts a new message rather than editing the old one: a Worker
 * cannot tell who pressed without spending the id's budget on a user id, and
 * an edit would let a bystander overwrite someone's roll.
 */
function dispatchComponent(
  payload: APIMessageComponentInteraction,
  commands: ReadonlyMap<string, Command>,
  options: DispatchOptions | undefined
): APIInteractionResponse | undefined {
  const customId = payload.data.custom_id

  if (isRerollId(customId)) {
    const target = decodeReroll(customId)
    if (target === undefined) return undefined
    const command = commands.get(target.commandName)
    if (command === undefined) {
      return errorResponse(`\`/${target.commandName}\` is no longer available.`, options)
    }
    const context = { options: target.options, userDisplayName: displayName(payload) }
    return run(command, context, target.hidden, options)
  }

  const values = 'values' in payload.data ? payload.data.values : []
  for (const command of commands.values()) {
    const view = command.handleComponent?.(customId, values)
    if (view !== undefined) {
      return {
        type: InteractionResponseType.UpdateMessage,
        data: {
          // An edit keeps the V2 flag: it cannot be removed once set.
          flags: MessageFlags.IsComponentsV2,
          allowed_mentions: NO_MENTIONS,
          components: view.map(container => container.toJSON())
        }
      }
    }
  }
  return undefined
}

/**
 * The response for one interaction, or `undefined` for a type the kit does
 * not handle, so the transport picks the HTTP status. A command's `hidden`
 * boolean option, when it has one, makes its reply ephemeral.
 */
export function dispatchInteraction(
  payload: APIInteraction,
  commands: ReadonlyMap<string, Command>,
  options?: DispatchOptions
): APIInteractionResponse | undefined {
  if (payload.type === InteractionType.Ping) return { type: InteractionResponseType.Pong }
  if (payload.type === InteractionType.MessageComponent) {
    return dispatchComponent(payload, commands, options)
  }
  if (payload.type !== InteractionType.ApplicationCommand) return undefined

  const { name } = payload.data
  const command = commands.get(name)
  if (command === undefined) {
    return errorResponse(`Unknown command: \`/${name}\`. It may have been removed.`, options)
  }

  const commandOptions = optionsFromPayload(
    'options' in payload.data ? payload.data.options : undefined
  )
  const context = { options: commandOptions, userDisplayName: displayName(payload) }
  return run(command, context, commandOptions.getBoolean('hidden') ?? false, options)
}

/** Commands by name, as `dispatchInteraction` takes them. */
export function commandMap(commands: readonly Command[]): ReadonlyMap<string, Command> {
  return new Map(commands.map(command => [command.data.name, command]))
}
