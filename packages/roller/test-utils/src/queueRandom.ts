// A deterministic queue of die values for tests: each value maps back to the
// fraction `roll()` turns into that face.
import type { RandomFn } from '../../src/types/core'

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
