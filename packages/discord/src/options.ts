/**
 * The slice of an interaction a command needs: its options and who ran it.
 *
 * A command body reads options through `CommandOptions` and never touches the
 * transport, so the same body answers a slash command and a reroll button,
 * and tests need no Discord payloads.
 */
import type { APIInteraction } from 'discord-api-types/v10'

/**
 * Option accessors, matching the subset of discord.js's shape actually used.
 *
 * Overloaded rather than plain `=> T | null` so that `required: true` narrows to
 * a non-null result, exactly as discord.js does. Without the overloads every
 * call site of a required option would need a redundant null check for a case
 * Discord's own validation makes impossible.
 */
export interface CommandOptions {
  getString(name: string, required: true): string
  getString(name: string, required?: boolean): string | null
  getInteger(name: string, required: true): number
  getInteger(name: string, required?: boolean): number | null
  getNumber(name: string, required: true): number
  getNumber(name: string, required?: boolean): number | null
  getBoolean(name: string, required: true): boolean
  getBoolean(name: string, required?: boolean): boolean | null
  /** The option an autocomplete is asking about, and what has been typed so far. */
  getFocused(): FocusedOption | null
}

export interface FocusedOption {
  readonly name: string
  readonly value: string
}

/** Who ran a command. */
export interface CommandUser {
  readonly id: string
  /** `global_name`, else `username`. */
  readonly name: string
}

export interface CommandContext {
  readonly options: CommandOptions
  /** The invoking user's display name: `global_name`, else `username`. */
  readonly userDisplayName: string
  readonly user: CommandUser
  /** `null` in a DM. */
  readonly guildId: string | null
  readonly channelId: string | null
  /** The user's client language, e.g. `en-US`, when Discord sends it. */
  readonly locale: string | null
  /** `roll` for `/su roll`; `null` for a command without subcommands. */
  readonly subcommand: string | null
  /** `table` for `/su table roll`; `null` without groups. */
  readonly subcommandGroup: string | null
  /** The raw interaction, for anything this shape leaves out. Absent in a test context. */
  readonly interaction?: APIInteraction
}

/** Option types that wrap others: a subcommand group and a subcommand. */
const SUBCOMMAND = 1
const SUBCOMMAND_GROUP = 2

interface RawOption {
  readonly name: string
  readonly type?: number
  readonly value?: unknown
  readonly focused?: boolean
  readonly options?: readonly RawOption[]
}

/** The leaf options of a payload, with the subcommand and group they sit under. */
export function readCommandOptions(raw: readonly RawOption[] | undefined): {
  readonly options: CommandOptions
  readonly subcommand: string | null
  readonly subcommandGroup: string | null
} {
  const [first] = raw ?? []
  if (first?.type === SUBCOMMAND_GROUP) {
    const [sub] = first.options ?? []
    return {
      options: optionsFromPayload(sub?.options),
      subcommand: sub?.name ?? null,
      subcommandGroup: first.name
    }
  }
  if (first?.type === SUBCOMMAND) {
    return {
      options: optionsFromPayload(first.options),
      subcommand: first.name,
      subcommandGroup: null
    }
  }
  return { options: optionsFromPayload(raw), subcommand: null, subcommandGroup: null }
}

/**
 * A context from parts, every field defaulted: what a reroll rebuilds and what
 * a test passes to `buildView`.
 */
export function commandContext(
  options: CommandOptions,
  fields: Partial<Omit<CommandContext, 'options'>> = {}
): CommandContext {
  const user = fields.user ?? { id: '0', name: fields.userDisplayName ?? 'Adventurer' }
  return {
    options,
    userDisplayName: fields.userDisplayName ?? user.name,
    user,
    guildId: fields.guildId ?? null,
    channelId: fields.channelId ?? null,
    locale: fields.locale ?? null,
    subcommand: fields.subcommand ?? null,
    subcommandGroup: fields.subcommandGroup ?? null,
    ...(fields.interaction === undefined ? {} : { interaction: fields.interaction })
  }
}

/** The context Discord's payload describes. */
export function contextFromInteraction(
  payload: APIInteraction,
  read: ReturnType<typeof readCommandOptions>
): CommandContext {
  const raw = payload.member?.user ?? payload.user
  const name = raw?.global_name ?? raw?.username ?? 'Adventurer'
  return commandContext(read.options, {
    user: { id: raw?.id ?? '0', name },
    guildId: payload.guild_id ?? null,
    channelId: payload.channel?.id ?? null,
    locale: 'locale' in payload ? payload.locale : null,
    subcommand: read.subcommand,
    subcommandGroup: read.subcommandGroup,
    interaction: payload
  })
}

/**
 * Read options out of a raw Discord interaction payload.
 *
 * Discord sends options as a flat array of `{ name, type, value }`. This maps
 * that to the same accessor shape discord.js exposes, so one command body
 * serves both transports.
 *
 * `required` is accepted and ignored on purpose: discord.js throws when a
 * required option is missing, but Discord itself will not send a command
 * invocation missing a required option — its own validation runs first.
 * Throwing here would turn a protocol impossibility into a runtime risk.
 */
export function optionsFromPayload(raw: readonly RawOption[] | undefined): CommandOptions {
  const byName = new Map((raw ?? []).map(option => [option.name, option.value]))
  const focused = (raw ?? []).find(option => option.focused === true)

  // Declared as functions rather than object-literal properties because only
  // function declarations can carry overload signatures, and the overloads are
  // what let `required: true` narrow away the null.
  function getString(name: string, required: true): string
  function getString(name: string, required?: boolean): string | null
  function getString(name: string): string | null {
    const value = byName.get(name)
    return typeof value === 'string' ? value : null
  }

  function getInteger(name: string, required: true): number
  function getInteger(name: string, required?: boolean): number | null
  function getInteger(name: string): number | null {
    const value = byName.get(name)
    return typeof value === 'number' ? value : null
  }

  function getBoolean(name: string, required: true): boolean
  function getBoolean(name: string, required?: boolean): boolean | null
  function getBoolean(name: string): boolean | null {
    const value = byName.get(name)
    return typeof value === 'boolean' ? value : null
  }

  function getNumber(name: string, required: true): number
  function getNumber(name: string, required?: boolean): number | null
  function getNumber(name: string): number | null {
    const value = byName.get(name)
    return typeof value === 'number' ? value : null
  }

  function getFocused(): FocusedOption | null {
    return focused === undefined ? null : { name: focused.name, value: String(focused.value ?? '') }
  }

  return { getString, getInteger, getNumber, getBoolean, getFocused }
}
