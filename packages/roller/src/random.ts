import { RollError } from './errors'
import type { RandomDie, RandomFn } from './types/core'

export type { RandomFn } from './types/core'

/**
 * Creates a deterministic random number generator from a seed.
 *
 * The same seed always gives the same sequence of numbers in `[0, 1)`, for
 * reproducible rolls, seeded tests and replayable sessions, and nearby seeds
 * (1, 2, 3...) give unrelated sequences. The seed is mixed by SplitMix32 into
 * the state of sfc32, a small fast generator that passes PractRand and
 * TestU01's BigCrush, and each number joins two of its 32-bit outputs, so it
 * has 53 random bits. It is not cryptographically secure.
 *
 * Any number is a seed: it is truncated to an integer, and integers beyond 32
 * bits and negative ones are mixed in whole.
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
  const whole = Number.isFinite(seed) ? Math.trunc(seed) : 0
  const low = (whole % 2 ** 32) >>> 0
  const high = (Math.floor(whole / 2 ** 32) % 2 ** 32) >>> 0
  // SplitMix32 spreads the seed over sfc32's state
  const mix = { state: (low ^ Math.imul(high, 0x85ebca6b)) >>> 0 }
  const splitMix = (): number => {
    mix.state = (mix.state + 0x9e3779b9) >>> 0
    const a = Math.imul(mix.state ^ (mix.state >>> 16), 0x21f0aaad)
    const b = Math.imul(a ^ (a >>> 15), 0x735a2d97)
    return (b ^ (b >>> 15)) >>> 0
  }
  const s = { a: splitMix(), b: splitMix(), c: splitMix() ^ high, d: 1 }
  const next = (): number => {
    s.d = (s.d + 1) >>> 0
    const t = (((s.a + s.b) >>> 0) + s.d) >>> 0
    s.a = (s.b ^ (s.b >>> 9)) >>> 0
    s.b = (s.c + (s.c << 3)) >>> 0
    s.c = (((s.c << 21) | (s.c >>> 11)) + t) >>> 0
    return t
  }
  // sfc32's authors discard its first outputs
  for (const _ of Array.from({ length: 12 })) next()
  return (): number => ((next() >>> 5) * 2 ** 26 + (next() >>> 6)) / 2 ** 53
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
 * @throws RollError when the queue runs out, a value is not a face of its die, or a
 *   draw names no die
 */
export function createReplayRandom(values: readonly number[]): RandomFn {
  const state = { index: 0 }
  return (die?: RandomDie): number => {
    const value = values[state.index]
    if (value === undefined) {
      throw new RollError(`createReplayRandom: queue exhausted after ${values.length} draw(s)`)
    }
    if (die === undefined) throw new RollError('createReplayRandom: a draw named no die')
    state.index += 1
    const position = die.faces === undefined ? value - 1 : die.faces.indexOf(value)
    if (position < 0 || position >= die.sides || !Number.isInteger(position)) {
      throw new RollError(`createReplayRandom: ${value} is not a face of a ${die.sides}-sided die`)
    }
    return position / die.sides
  }
}
