import type { RandomDie, RandomFn } from './lib/random'

export type { RandomFn } from './lib/random'

/**
 * Creates a deterministic random number generator from a seed.
 *
 * Uses a linear congruential generator (LCG) so the same seed always produces
 * the same sequence of numbers in `[0, 1)` — useful for reproducible rolls,
 * seeded tests, and replayable sessions.
 *
 * The modulo is normalized so any integer seed (including negative seeds) yields
 * a value in `[0, 1)`. JavaScript's `%` keeps the dividend's sign, so a negative
 * seed could otherwise drive the state negative and produce impossible dice
 * faces; `((x % m) + m) % m` keeps the state in `[0, m)`.
 *
 * @param seed - Initial seed value (any integer)
 * @returns A `RandomFn` returning pseudo-random numbers in `[0, 1)`
 *
 * @example
 * ```ts
 * import { roll } from '@randsum/roller/roll'
 * import { createSeededRandom } from '@randsum/roller/random'
 *
 * const seeded = createSeededRandom(42)
 * const result = roll('1d20', { randomFn: seeded })
 * ```
 */
export function createSeededRandom(seed: number): RandomFn {
  const state = { seed }
  const m = 2 ** 32

  return (): number => {
    // LCG parameters (same constants used by many standard libraries).
    state.seed = (((state.seed * 1664525 + 1013904223) % m) + m) % m
    return state.seed / m
  }
}

/**
 * Options describing a pre-determined sequence of die values for
 * {@link createQueueRandom}.
 */
export interface QueueRandomOptions {
  readonly sides: number
  readonly rolls: readonly number[]
  readonly rerollRolls?: readonly number[]
  readonly explodeRolls?: readonly number[]
  readonly compoundRolls?: readonly number[]
  readonly penetrateRolls?: readonly number[]
  readonly sequenceRolls?: readonly number[]
}

/**
 * Creates a deterministic random function from pre-determined die values.
 *
 * Accepts literal die values (e.g. `[3, 5, 2]`) and returns a `RandomFn` that
 * maps each value back to the correct `[0, 1)` range for use with `roll()`.
 * Ideal for replaying an exact sequence of rolls.
 *
 * The roller converts `randomFn()` to a die value via
 * `Math.floor(rng() * sides) + 1`, so to produce die value `v` on a die with
 * `sides` sides, `rng()` must return `(v - 1) / sides`.
 *
 * Roll arrays form one queue, consumed in this order (a modifier written earlier
 * draws earlier, so list values in the order they are drawn):
 *   rolls → rerollRolls → explodeRolls → compoundRolls → penetrateRolls → sequenceRolls
 *
 * @throws Error if the queue is exhausted before all calls are satisfied
 *
 * @public Published on the ./random subpath for external replay/audit consumers;
 * in-repo, the notation-spec reference adapter and roller's tests use it.
 */
export function createQueueRandom(options: QueueRandomOptions): RandomFn {
  const { sides, rolls, rerollRolls, explodeRolls, compoundRolls, penetrateRolls, sequenceRolls } =
    options

  const queue = [
    ...rolls,
    ...(rerollRolls ?? []),
    ...(explodeRolls ?? []),
    ...(compoundRolls ?? []),
    ...(penetrateRolls ?? []),
    ...(sequenceRolls ?? [])
  ]

  const state = { index: 0 }

  return (): number => {
    const value = queue[state.index]
    if (value === undefined) {
      throw new Error(
        `createQueueRandom: queue exhausted after ${queue.length} call(s). Provide more rolls.`
      )
    }
    state.index += 1
    return (value - 1) / sides
  }
}

/**
 * Creates a random function that replays die values in the order they are drawn,
 * whatever die each is for. The roller tells its random source which die it draws
 * for (`RandomDie`), so each value maps to the right fraction: on a Fate or
 * zero-bias die a value is one of its faces, and on any other die it counts from 1
 * (a Custom Faces value is its face's position in the list, from 1).
 *
 * Unlike {@link createQueueRandom}, one queue serves notation whose dice differ in
 * size (`1d20+4dF`, `{1d6,1d8}kh`). A draw dice shuffle asks for no die, so it
 * cannot be replayed.
 *
 * @throws Error when the queue runs out, a value is not a face of its die, or a
 *   draw names no die
 */
export function createReplayRandom(values: readonly number[]): RandomFn {
  const state = { index: 0 }
  return (die?: RandomDie): number => {
    const value = values[state.index]
    if (value === undefined) {
      throw new Error(`createReplayRandom: queue exhausted after ${values.length} draw(s)`)
    }
    if (die === undefined) throw new Error('createReplayRandom: a draw named no die')
    state.index += 1
    const position = die.faces === undefined ? value - 1 : die.faces.indexOf(value)
    if (position < 0 || position >= die.sides || !Number.isInteger(position)) {
      throw new Error(`createReplayRandom: ${value} is not a face of a ${die.sides}-sided die`)
    }
    return position / die.sides
  }
}
