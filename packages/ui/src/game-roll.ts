// A game roll in words, for any surface: the game's name, what the rules make
// of the roll, and what it changes. Headless: no Lit, no DOM. The MCP card reads
// it; a bot or a page can too.
import type { RollRecord } from '@randsum/roller'

/** Each @randsum/games game's name, by its shortcode. */
export const GAME_TITLES: Readonly<Record<string, string>> = {
  blades: 'Blades in the Dark',
  daggerheart: 'Daggerheart',
  fate: 'Fate',
  fifth: 'D&D 5e',
  pbta: 'Powered by the Apocalypse',
  'root-rpg': 'Root',
  salvageunion: 'Salvage Union'
}

/** The parts of a game roll this reads: any `@randsum/games` result fits. */
export interface GameRollLike {
  readonly total: number
  readonly result: unknown
  readonly rolls?: readonly RollRecord[]
  readonly headline?: string
  readonly success?: boolean | undefined
  readonly effects?: Readonly<Record<string, number | undefined>>
}

export interface GameRollEffect {
  readonly resource: string
  readonly change: number
  /** `+1 Hope`, `−1 Stress` */
  readonly text: string
}

export interface GameRollView {
  /** `Daggerheart` */
  readonly title: string
  readonly total: number
  /** What a player says: the game's headline (`13 with Hope`), else its outcome (`Strong hit`). */
  readonly said: string | undefined
  /** Whether the roll met its target, when the game knows one. */
  readonly success: boolean | undefined
  readonly effects: readonly GameRollEffect[]
  readonly records: readonly RollRecord[]
}

const isFields = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null

const capitalize = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1)

/** A result's outcome in words: `strong_hit` → `Strong hit`, a table row's label, or none for a number. */
export function outcomeText(result: unknown): string | undefined {
  if (typeof result === 'string') return capitalize(result.replace(/_/g, ' '))
  if (isFields(result) && typeof result['label'] === 'string') return result['label']
  return undefined
}

/** `+1 Hope`, `−1 Stress`: an effect as a player reads it. */
export function effectText(resource: string, change: number): string {
  const sign = change < 0 ? '−' : '+'
  return `${sign}${String(Math.abs(change))} ${capitalize(resource)}`
}

/** A game roll as words: its title, what it says, and what it changes. */
export function describeGameRoll(game: string, roll: GameRollLike): GameRollView {
  const effects = Object.entries(roll.effects ?? {}).flatMap(([resource, change]) =>
    change === undefined || change === 0
      ? []
      : [{ resource, change, text: effectText(resource, change) }]
  )
  return {
    title: GAME_TITLES[game] ?? game,
    total: roll.total,
    said: roll.headline ?? outcomeText(roll.result),
    success: roll.success,
    effects,
    records: roll.rolls ?? []
  }
}
