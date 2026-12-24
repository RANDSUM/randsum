// The reference adapter's logic: answer one RDN conformance request with
// @randsum/roller, replaying the request's die values through createReplayRandom.
// adapter.ts wraps it in the stdio protocol; the package's tests call it directly.
import { type DiceNotation, roll } from '@randsum/roller'
import type { RandomFn } from '@randsum/roller'
import { createReplayRandom } from '@randsum/roller/random'
import type { AdapterResponse, VectorRequest } from '../../src/runner'

/**
 * The request's die values as one queue, in the order they are drawn (spec
 * Section 11.3): the field names say what drew a value, not when. The roller
 * tells its random source which die each draw is for, so one queue serves dice of
 * every size and kind, and `seedSides` is not needed.
 */
function queueOf(request: VectorRequest): number[] {
  return [
    ...(request.seedRolls ?? []),
    ...(request.rerollRolls ?? []),
    ...(request.explodeRolls ?? []),
    ...(request.compoundRolls ?? []),
    ...(request.penetrateRolls ?? []),
    ...(request.sequenceRolls ?? [])
  ]
}

/** How many evaluations the notation's trailing repeats ask for (`4d6x2x3` is six). */
function repeatCount(notation: string): number {
  const repeats = /(?<!ma)(?:x[1-9]\d*)+$/i.exec(notation)?.[0] ?? ''
  return [...repeats.matchAll(/x(\d+)/gi)].reduce((n, [, count = '1']) => n * Number(count), 1)
}

/** Counts the values `random` hands out, for the response's `draws`. */
function counted(random: RandomFn): { readonly fn: RandomFn; readonly draws: () => number } {
  const state = { n: 0 }
  return {
    fn: die => {
      state.n += 1
      return random(die)
    },
    draws: () => state.n
  }
}

/** The replay queue's own error: the request gave fewer values than the roll drew. */
const QUEUE_EXHAUSTED = /^createReplayRandom: queue exhausted/

export function evaluate(request: VectorRequest): AdapterResponse {
  // Draw dice shuffle in their own way, which the queue cannot replay (spec
  // Section 11.3): roll them at random and say so. So does a claim test that asks
  // for the implementation's own random source, and a request with no values at
  // all (one that expects an error), so that notation the roller wrongly accepts
  // gives a result rather than an empty queue's error.
  const queue = queueOf(request)
  const unseeded =
    request.random === true ||
    queue.length === 0 ||
    /(?:^|[^a-z])\d*DD\d+/i.test(request.notation.trim())
  if (unseeded) return rollWith(request, Math.random, false)
  const replayed = rollWith(request, createReplayRandom(queue), true)
  // Running out of values is the request's shortfall, not a rejection of the
  // notation: roll it again at random, so that notation the roller wrongly
  // accepts answers with a result and cannot pass a test that expects an error.
  if (replayed.error !== undefined && QUEUE_EXHAUSTED.test(replayed.error)) {
    return rollWith(request, Math.random, false)
  }
  return replayed
}

function rollWith(request: VectorRequest, random: RandomFn, seeded: boolean): AdapterResponse {
  const { id } = request
  const notation = request.notation.trim()
  const source = counted(random)
  const unseeded = seeded ? {} : { seeded: false }
  try {
    const result = roll(request.notation as DiceNotation, { randomFn: source.fn })
    const draws = source.draws()
    const record = result.rolls[0]
    if (record === undefined) return { id, error: 'roll() returned no pool' }
    const custom = record.customResults
    if (custom !== undefined) {
      return { id, pool: custom, total: null, ...unseeded, draws }
    }
    // A repeated notation answers with each evaluation's pool and total.
    const repeats = repeatCount(notation)
    if (repeats > 1) {
      const perEvaluation = result.rolls.length / repeats
      const results = Array.from({ length: repeats }, (_, i) => {
        const records = result.rolls.slice(i * perEvaluation, (i + 1) * perEvaluation)
        return {
          pool: records.flatMap(pooled => pooled.rolls),
          total: records.reduce((sum, pooled) => sum + pooled.appliedTotal, 0)
        }
      })
      return { id, results, ...unseeded, draws }
    }
    // Several pools answer as one: their dice one after another, in notation order.
    const pool = result.rolls.flatMap(pooled => pooled.rolls)
    return { id, pool, total: result.total, ...unseeded, draws }
  } catch (error) {
    return {
      id,
      error: error instanceof Error ? error.message : String(error),
      draws: source.draws()
    }
  }
}
