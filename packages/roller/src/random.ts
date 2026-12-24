import type { RandomDie, RandomFn } from './types/core'

export type { RandomFn } from './types/core'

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
 * Creates a random function that replays die values in the order they are drawn,
 * whatever die each is for. The roller tells its random source which die it draws
 * for (`RandomDie`), so each value maps to the right fraction: on a Fate or
 * zero-bias die a value is one of its faces, and on any other die it counts from 1
 * (a Custom Faces value is its face's position in the list, from 1).
 * One queue serves notation whose dice differ in size (`1d20+4dF`,
 * `{1d6,1d8}kh`). A roll's `draws` is such a queue:
 * `roll(notation, { randomFn: createReplayRandom(result.draws) })` repeats it.
 * A draw dice shuffle asks for no die, so it cannot be replayed.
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
