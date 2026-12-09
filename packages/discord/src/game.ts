/**
 * Any `@randsum/games` game as a slash command, from the game's own spec:
 *
 *   import { inputs, roll } from '@randsum/games/daggerheart'
 *   export const dh = gameCommand({ name: 'dh', game: 'daggerheart', inputs, roll })
 *
 * The options come from the spec's inputs (bounds, choices, which are
 * required), the reply from what the roll announces (headline, success,
 * effects), and the dice from the same Lanes layout the web components draw.
 * A bot tunes the copy and colours; it never restates the rules.
 */
import type { ContainerBuilder, SlashCommandOptionsOnlyBuilder } from '@discordjs/builders'
import { SlashCommandBuilder } from '@discordjs/builders'
import type { RollRecord } from '@randsum/roller'
import { describeGameRoll } from '@randsum/ui/game-roll'
import type { GameRollLike } from '@randsum/ui/game-roll'
import type { RollView, SyncCommand } from './dispatch'
import { lanesOr } from './lanes'
import type { CommandContext } from './options'
import { encodeReroll } from './reroll'
import { rollContainer } from './view'
import type { ViewFact } from './view'

/** One input as a game subpath's `inputs` export declares it. */
export interface GameInputSpec {
  readonly type: string
  readonly minimum?: number
  readonly maximum?: number
  readonly enum?: readonly string[]
  readonly default?: unknown
  readonly optional?: boolean
  readonly description?: string
}

export type GameInputs = Readonly<Record<string, GameInputSpec>>

/** What a game's `roll()` returns, as far as a reply needs it. */
export interface GameRoll extends GameRollLike {
  readonly rolls: readonly RollRecord[]
}

/** The input a command passes to a game's `roll()`: only the options the user set. */
export type GameInput = Readonly<Record<string, string | number | boolean>>

/** Accents for a reply with no game colours of its own: Discord's own green, red and blurple. */
export const GAME_ACCENTS: {
  readonly success: number
  readonly failure: number
  readonly neutral: number
} = {
  success: 0x57f287,
  failure: 0xed4245,
  neutral: 0x5865f2
}

export interface GameReplyOptions {
  /** The accent bar. Default: green on success, red on failure, else blurple. */
  readonly accent?: number
  /** Facts shown above the dice: modifiers, a Difficulty. */
  readonly facts?: readonly ViewFact[]
  readonly rerollId?: string | undefined
  readonly footer?: string
}

function poolLine(record: RollRecord): string {
  return `**${record.notation}**  ${record.rolls.join(' ')}`
}

/**
 * One game roll as a reply: the game's headline (else its outcome) with the
 * total, its effects (`+1 Hope · −1 Stress`), then the dice.
 */
export function gameContainer(
  game: string,
  roll: GameRoll,
  options?: GameReplyOptions
): ContainerBuilder {
  const view = describeGameRoll(game, roll)
  const total = String(view.total)
  const said = view.said ?? total
  // The total as a whole number in the text: `13 with Hope` says it, `Roll 2 more` does not say 12.
  const saysTotal = new RegExp(`(^|\\D)${total}(\\D|$)`).test(said)
  const headline = saysTotal ? said : `${said}  ·  ${total}`
  const accent =
    options?.accent ??
    (view.success === true
      ? GAME_ACCENTS.success
      : view.success === false
        ? GAME_ACCENTS.failure
        : GAME_ACCENTS.neutral)
  return rollContainer({
    accent,
    headline,
    consequence: view.effects.map(effect => effect.text).join('  ·  '),
    ...(options?.facts === undefined ? {} : { facts: options.facts }),
    body: lanesOr(roll, view.records.map(poolLine)),
    derivation: view.title,
    rerollId: options?.rerollId,
    ...(options?.footer === undefined ? {} : { footer: options.footer })
  })
}

/** `rollingWith` → `rolling_with`: Discord option names are lower case. */
export function optionName(input: string): string {
  return input.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`).slice(0, 32)
}

function words(input: string): string {
  const spaced = input.replace(/[A-Z]/g, letter => ` ${letter.toLowerCase()}`)
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

const isRequired = (spec: GameInputSpec): boolean =>
  spec.default === undefined && spec.optional !== true

export interface GameCommandOptions<R extends GameRoll> {
  /** The slash command's name: `dh`. */
  readonly name: string
  /** The game's shortcode, for its title: `daggerheart`. */
  readonly game: string
  /** The game subpath's `inputs` export. */
  readonly inputs: GameInputs
  /** The game subpath's `roll`. */
  roll(input: GameInput): R
  /** Default `Roll <game title>`. */
  readonly description?: string
  /** An option's description by input name, over the spec's own. */
  readonly descriptions?: Readonly<Record<string, string>>
  /** Choices for a free string input (at most 25), such as a table name. */
  readonly choices?: Readonly<Record<string, readonly string[]>>
  /** The accent for a roll, when the game has colours of its own. */
  readonly accent?: (roll: R) => number
  /** Facts for a roll, shown above its dice. */
  readonly facts?: (roll: R, input: GameInput) => readonly ViewFact[]
  readonly footer?: string
}

/** A complete slash command for a game: options from its inputs, the reply from its roll. */
/** A game command: its view is built at once, so callers (and tests) can read it directly. */
export type GameCommand = SyncCommand

export function gameCommand<R extends GameRoll>(options: GameCommandOptions<R>): GameCommand {
  // Discord wants required options first.
  const entries = Object.entries(options.inputs).sort(
    ([, a], [, b]) => Number(isRequired(b)) - Number(isRequired(a))
  )

  const describe = (input: string, spec: GameInputSpec): string =>
    (options.descriptions?.[input] ?? spec.description ?? words(input)).slice(0, 100)

  const data = entries.reduce<SlashCommandOptionsOnlyBuilder>(
    (builder, [input, spec]) => {
      const name = optionName(input)
      const description = describe(input, spec)
      const required = isRequired(spec)
      if (spec.type === 'integer') {
        return builder.addIntegerOption(option => {
          const base = option.setName(name).setDescription(description).setRequired(required)
          const low = spec.minimum === undefined ? base : base.setMinValue(spec.minimum)
          return spec.maximum === undefined ? low : low.setMaxValue(spec.maximum)
        })
      }
      if (spec.type === 'boolean') {
        return builder.addBooleanOption(option =>
          option.setName(name).setDescription(description).setRequired(required)
        )
      }
      const choices = spec.enum ?? options.choices?.[input] ?? []
      return builder.addStringOption(option => {
        const base = option.setName(name).setDescription(description).setRequired(required)
        // A free string input stays free: an empty choice list would leave nothing to pick.
        return choices.length === 0
          ? base
          : base.addChoices(...choices.slice(0, 25).map(value => ({ name: value, value })))
      })
    },
    new SlashCommandBuilder()
      .setName(options.name)
      .setDescription(
        (
          options.description ??
          `Roll ${describeGameRoll(options.game, { total: 0, result: undefined }).title}`
        ).slice(0, 100)
      )
  )
  // The kit's own `hidden` option, unless the game has an input by that name.
  const ownsHidden = entries.some(([input]) => optionName(input) === 'hidden')
  const command = ownsHidden
    ? data
    : data.addBooleanOption(option =>
        option.setName('hidden').setDescription('Show the roll only to you').setRequired(false)
      )

  const read = (
    context: CommandContext,
    input: string,
    spec: GameInputSpec
  ): string | number | boolean | null => {
    const name = optionName(input)
    if (spec.type === 'integer') return context.options.getInteger(name)
    if (spec.type === 'boolean') return context.options.getBoolean(name)
    return context.options.getString(name)
  }

  const buildView = (context: CommandContext): RollView => {
    const input = Object.fromEntries(
      entries.flatMap(([name, spec]) => {
        const value = read(context, name, spec)
        return value === null ? [] : [[name, value] as const]
      })
    )
    const roll = options.roll(input)
    const hidden = context.options.getBoolean('hidden') ?? false
    const rerollId = encodeReroll(
      options.name,
      Object.fromEntries([
        // encodeReroll drops `false`, which decodes as the spec's default, so
        // an explicit false is kept as text where that default is not false.
        ...entries.flatMap(([name, spec]) => {
          const value = input[name]
          if (value === undefined) return []
          const kept = value === false && spec.default !== false ? 'false' : value
          return [[optionName(name), kept] as const]
        }),
        ['hidden', hidden] as const
      ])
    )
    return [
      gameContainer(options.game, roll, {
        ...(options.accent === undefined ? {} : { accent: options.accent(roll) }),
        ...(options.facts === undefined ? {} : { facts: options.facts(roll, input) }),
        rerollId,
        ...(options.footer === undefined ? {} : { footer: options.footer })
      })
    ]
  }

  return { data: command, buildView }
}
