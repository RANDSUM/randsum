// Answers one rdn-conformance request with the roller's core, replaying the
// request's die values (spec Section 11.3). adapter.ts wraps it in the runner's
// JSON Lines protocol over stdio.
import type { DiceSource, DieDraw } from '../src/core/evaluate'
import { evaluate } from '../src/core/evaluate'
import { parse } from '../src/core/parser'

export interface Request {
  readonly id: number
  readonly notation: string
  readonly seedRolls?: readonly number[]
  readonly rerollRolls?: readonly number[]
  readonly explodeRolls?: readonly number[]
  readonly compoundRolls?: readonly number[]
  readonly penetrateRolls?: readonly number[]
  readonly sequenceRolls?: readonly number[]
  readonly random?: true
}

type Face = number | string

export interface Response {
  readonly id: number
  readonly pool?: readonly Face[]
  readonly total?: number | null
  readonly results?: readonly { readonly pool: readonly Face[]; readonly total: number | null }[]
  readonly error?: string
  readonly seeded?: false
  readonly draws?: number
}

/** The request's values as one queue in draw order (Section 11.3). */
function queueOf(request: Request): number[] {
  return [
    ...(request.seedRolls ?? []),
    ...(request.rerollRolls ?? []),
    ...(request.explodeRolls ?? []),
    ...(request.compoundRolls ?? []),
    ...(request.penetrateRolls ?? []),
    ...(request.sequenceRolls ?? [])
  ]
}

class Exhausted extends Error {}

/**
 * Replays the queue. A Custom Faces value is a face's position; a Fate, Zero-Bias
 * or Coin value is the face itself (Section 11.3), which maps back to its position.
 */
function replay(queue: readonly number[]): DiceSource {
  const state = { at: 0 }
  return (die: DieDraw) => {
    const value = queue[state.at]
    if (value === undefined) throw new Exhausted('The request ran out of die values')
    state.at += 1
    return die.alias === undefined || die.faces === undefined ? value : die.faces.indexOf(value) + 1
  }
}

const random: DiceSource = die => Math.floor(Math.random() * die.sides) + 1

function counted(source: DiceSource): { source: DiceSource; draws: () => number } {
  const state = { n: 0 }
  return {
    source: die => {
      state.n += 1
      return source(die)
    },
    draws: () => state.n
  }
}

export function respond(request: Request): Response {
  const queue = queueOf(request)
  // Draw dice shuffle, which a queue cannot replay (Section 11.3), and a request
  // with no values rolls at random, so notation wrongly accepted still answers.
  const unseeded =
    request.random === true || queue.length === 0 || /(?:^|[^a-z])\d*dd\d/i.test(request.notation)
  if (unseeded) return run(request, random, false)
  try {
    return run(request, replay(queue), true)
  } catch (error) {
    if (error instanceof Exhausted) return run(request, random, false)
    throw error
  }
}

function run(request: Request, base: DiceSource, seeded: boolean): Response {
  const { id } = request
  const { source, draws } = counted(base)
  const flag = seeded ? {} : { seeded: false as const }
  try {
    const evaluations = evaluate(parse(request.notation), source)
    const results = evaluations.map(e => ({
      pool: e.dice.flatMap(d => d.pool),
      total: e.total
    }))
    if (results.length > 1) return { id, results, ...flag, draws: draws() }
    const [only] = results
    return { id, pool: only?.pool ?? [], total: only?.total ?? null, ...flag, draws: draws() }
  } catch (error) {
    if (error instanceof Exhausted) throw error
    return { id, error: error instanceof Error ? error.message : String(error), draws: draws() }
  }
}
