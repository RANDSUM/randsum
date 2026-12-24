import type { RandomFn } from '../../types/core'

export type { RandomDie, RandomFn } from '../../types/core'

/**
 * Generates a random integer from 0 to max-1 (exclusive).
 *
 * @param max - Upper bound (exclusive)
 * @param rng - Random number generator (default: Math.random)
 * @param faces - The die's listed numeric faces, told to `rng` with `max`
 * @returns Random integer in range [0, max)
 */
export function coreRandom(
  max: number,
  rng: RandomFn = Math.random,
  faces?: readonly number[]
): number {
  return Math.floor(rng(faces === undefined ? { sides: max } : { sides: max, faces }) * max)
}
