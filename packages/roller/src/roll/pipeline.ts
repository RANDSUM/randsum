import { RollError } from '../errors'
import type { RandomFn } from '../lib/random'
import { coreRandom, coreSpreadRolls } from '../lib/random'
import { MODIFIER_ORDER, type ModifierContext, applyAllModifiers } from '../modifiers'
import type { RegistryProcessResult } from '../modifiers/schema'
import type { RollParams, RollRecord } from '../types'

/**
 * `count` values from [1..sides] in random order: Fisher-Yates, stopped once
 * enough places are settled, so one card from a large deck costs one draw.
 */
function shuffledPool(sides: number, count: number, rng: RandomFn): number[] {
  const pool = Array.from({ length: sides }, (_, i) => i + 1)

  for (const i of Array.from({ length: Math.min(count, sides - 1) }, (_, k) => sides - 1 - k)) {
    const j = Math.floor(rng() * (i + 1))
    const temp = pool[i] ?? 0
    pool[i] = pool[j] ?? 0
    pool[j] = temp
  }

  return pool.slice(sides - count)
}

/**
 * Draw values without replacement from a pool of [1..sides].
 * If quantity exceeds sides, the pool reshuffles after exhaustion and drawing
 * continues from the fresh pool until all `quantity` values are produced.
 * Example: `8DD6` returns 8 values — a permutation of [1..6] followed by
 * 2 more values drawn from a reshuffled pool.
 *
 * Design decision: reshuffle (not cap) is the intended behavior.
 * The spec (RDN v1.0-alpha §4.4) and site docs both describe this semantics.
 */
function drawWithoutReplacement(quantity: number, sides: number, rng: RandomFn): number[] {
  const fullBatches = Array.from({ length: Math.floor(quantity / sides) }, () =>
    shuffledPool(sides, sides, rng)
  ).flat()
  const remainder = quantity % sides
  return remainder > 0 ? [...fullBatches, ...shuffledPool(sides, remainder, rng)] : fullBatches
}

/**
 * Perform geometric rolls: for each of `quantity` sequences, roll dN until
 * a non-maximum value appears. Returns the actual die values from all
 * sequences concatenated.
 * Each sequence is capped at 1000 rolls to prevent infinite loops.
 */
function geometricRolls(quantity: number, sides: number, rng: RandomFn): number[] {
  const results: number[] = []
  for (const _ of Array.from({ length: quantity })) {
    for (const __ of Array.from({ length: 1000 })) {
      const value = coreRandom(sides, rng) + 1
      results.push(value)
      if (value !== sides) break
    }
  }
  return results
}

const CUSTOM_FACES = /d\{/i

/**
 * The faces a draw tells the random source (`RandomDie`): a Fate or zero-bias
 * die's numbers. A Custom Faces die's draw names only its size, since its faces
 * are counted by position (RDN 11.3).
 */
function listedFaces<T>(params: RollParams<T>): readonly number[] | undefined {
  return params.faces === undefined && !CUSTOM_FACES.test(params.notation)
    ? params.numericFaces
    : undefined
}

/**
 * Generate the initial dice rolls before any modifiers are applied.
 */
function initialRollsFor<T>(params: RollParams<T>, rng: RandomFn): number[] {
  const { sides, quantity, draw, geometric, numericFaces } = params
  const listed = listedFaces(params)
  if (draw === true) return drawWithoutReplacement(quantity, sides, rng)
  if (geometric === true) return geometricRolls(quantity, sides, rng)
  if (numericFaces !== undefined) {
    return Array.from(
      { length: quantity },
      () => numericFaces[coreRandom(numericFaces.length, rng, listed)] ?? 0
    )
  }
  return coreSpreadRolls(quantity, sides, rng)
}

/**
 * Apply all modifiers to the rolls in the order they were written.
 */
function modify<T>(
  params: RollParams<T>,
  initialRolls: number[],
  rng: RandomFn
): RegistryProcessResult {
  const { sides, quantity, modifiers, numericFaces } = params
  if (!MODIFIER_ORDER.some(key => modifiers[key] !== undefined)) {
    return { rolls: initialRolls, logs: [], totalTransformers: [] }
  }

  const listed = listedFaces(params)
  const rollOne =
    numericFaces !== undefined
      ? (): number => numericFaces[coreRandom(numericFaces.length, rng, listed)] ?? 0
      : (): number => coreRandom(sides, rng) + 1
  const ctx: ModifierContext = {
    rollOne,
    parameters: { sides, quantity },
    randomFn: rng
  }
  return applyAllModifiers(modifiers, initialRolls, ctx)
}

/**
 * A value the roller can report exactly. Past `Number.MAX_SAFE_INTEGER` a
 * number silently rounds, and `**` or `*` on a large pool can reach infinity.
 */
export function assertExact(value: number, what: string, notation: string): void {
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
    throw new RollError(
      `The ${what} of "${notation}" is too large to represent exactly (beyond ${Number.MAX_SAFE_INTEGER})`
    )
  }
}

/**
 * Execute a single dice roll: generate the initial rolls, apply the modifiers,
 * compute the total and build the record.
 *
 * @param parameters - Fully resolved roll parameters
 * @param rng - Optional custom random function
 * @returns Complete roll record
 */
export function executeRollPipeline<T>(
  parameters: RollParams<T>,
  rng: RandomFn = Math.random
): RollRecord<T> {
  const initialRolls = initialRollsFor(parameters, rng)
  const { rolls, logs, totalTransformers } = modify(parameters, initialRolls, rng)
  const total = totalTransformers.reduce(
    (current, transform) => transform(current, rolls),
    rolls.reduce((acc, cur) => acc + cur, 0)
  )

  const { faces, arithmetic, description, argument, notation, label } = parameters
  for (const value of rolls) assertExact(value, 'pool', notation)
  assertExact(total, 'total', notation)
  return {
    ...(faces ? { customResults: initialRolls.map<T>(roll => faces[roll - 1] as T) } : {}),
    parameters,
    argument,
    notation,
    description,
    ...(label !== undefined ? { label } : {}),
    initialRolls,
    modifierLogs: logs,
    rolls,
    appliedTotal: arithmetic === 'subtract' ? -total : total,
    total
  }
}
