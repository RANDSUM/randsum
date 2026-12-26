import type { RollExpression } from '@randsum/roller'

/**
 * Generic type for game-specific roll results.
 * When TDetails is undefined, `details` is omitted from the type.
 * When TDetails is a concrete type, `details` is required.
 *
 * Every result carries what reproduces and explains it: `expressions`, each
 * notation the game rolled as it ran (in the order rolled), and `draws`, every
 * face drawn. `roll(sameInput, { randomFn: createReplayRandom(result.draws) })`
 * repeats the roll, and the records in `rolls` (their `appliedTotal`s) add up to
 * `total`.
 *
 * @template TResult - The type of the game-specific result (e.g., 'hit', 'miss', 'critical')
 * @template TDetails - Additional details about the roll, or undefined if none
 * @template TRollRecord - The type of roll record (typically RollRecord from @randsum/roller)
 * @template TTotal - `number`, or `null` for a table die with string faces, which has no total
 */
export type GameRollResult<
  TResult,
  TDetails = undefined,
  TRollRecord = never,
  TTotal extends number | null = number
> = GameRollCore<TResult, TDetails, TRollRecord, TTotal> & {
  /** Each notation the game rolled, as it ran, in the order rolled */
  readonly expressions: readonly RollExpression[]
  /** Every face drawn, in order: `createReplayRandom(draws)` repeats the roll */
  readonly draws: readonly number[]
}

/** A game roll's result before its expressions and draws are attached. */
export type GameRollCore<
  TResult,
  TDetails = undefined,
  TRollRecord = never,
  TTotal extends number | null = number
> = TDetails extends undefined
  ? { readonly rolls: readonly TRollRecord[]; readonly total: TTotal; readonly result: TResult }
  : {
      readonly rolls: readonly TRollRecord[]
      readonly total: TTotal
      readonly result: TResult
      readonly details: TDetails
    }

/**
 * Options every game `roll()` takes as its last argument.
 */
export interface GameRollOptions {
  /**
   * The random source for every die the roll throws, as `@randsum/roller` takes it:
   * a function returning a number in `[0, 1)`. Pass `createSeededRandom(seed)` from
   * `@randsum/roller/random` for repeatable rolls and deterministic tests.
   */
  readonly randomFn?: () => number
}

/**
 * What a game's rules say about a roll, for games whose spec has an `announce`
 * block (e.g. Daggerheart). Merged into the roll's result.
 *
 * @template TEffect - The resources an outcome can change (e.g. 'hope' | 'stress' | 'fear')
 */
export interface GameRollAnnouncement<TEffect extends string = string> {
  /** The line the rules have a player say: "13 with Hope", "Critical Success!". */
  readonly headline: string
  /** Whether the roll met its target; `undefined` when no target was given. */
  readonly success: boolean | undefined
  /** The total less the target; `undefined` when no target was given. */
  readonly margin: number | undefined
  /** What the outcome changes, by resource: `{ hope: 1, stress: -1 }`. Empty when it changes nothing. */
  readonly effects: Readonly<Partial<Record<TEffect, number>>>
}
