// Roller's RDN conformance adapter: answer one conformance request with roll(),
// replaying the request's die values through createReplayRandom. adapter.ts wraps
// it in the stdio protocol for `rdn-conformance` (from @randsum/notation-spec,
// the spec's own repository); the spec tests call it directly.
import type {
  AdapterResponse,
  RecordNode,
  RecordStep,
  RollRecordJson,
  VectorRequest
} from '@randsum/notation-spec'
import type { DiceNotation, RandomFn, RollExpression, RollRecord, RollStep } from '../../../src'
import { createReplayRandom, createSeededRandom } from '../../../src/random'
import { roll } from '../../../src/roll'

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
  // A seed asks for roller's own seeded generator (spec Section 10.9.3): the
  // same seed gives the same roll, in this process or any other.
  const { seed } = request as VectorRequest & { readonly seed?: number }
  if (typeof seed === 'number') return rollWith(request, createSeededRandom(seed), false)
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
  const source = counted(random)
  const unseeded = seeded ? {} : { seeded: false }
  try {
    const result = roll(request.notation as DiceNotation, { randomFn: source.fn })
    const draws = source.draws()
    const record = result.rolls[0]
    if (record === undefined) return { id, error: 'roll() returned no pool' }
    const custom = record.customResults
    if (custom !== undefined) {
      const [expression] = result.expressions
      const recorded =
        expression === undefined ? {} : { record: recordOf(expression, result.rolls) }
      return { id, pool: custom, total: null, ...recorded, ...unseeded, draws }
    }
    // A repeated notation answers with each evaluation's pool and total.
    if (result.evaluations !== undefined) {
      const results = result.evaluations.map(evaluation => ({
        pool: evaluation.rolls.flatMap(pooled => pooled.rolls),
        total: evaluation.total,
        record: recordOf(evaluation.expression, evaluation.rolls)
      }))
      return { id, results, ...unseeded, draws }
    }
    // Several pools answer as one: their dice one after another, in notation order.
    const pool = result.rolls.flatMap(pooled => pooled.rolls)
    const [expression] = result.expressions
    const recorded = expression === undefined ? {} : { record: recordOf(expression, result.rolls) }
    return { id, pool, total: result.total, ...recorded, ...unseeded, draws }
  } catch (error) {
    return {
      id,
      error: error instanceof Error ? error.message : String(error),
      draws: source.draws()
    }
  }
}

/**
 * The roll record of the Records profile (spec Section 10.9), read from roller's
 * own record: its expression tree, and for each die expression the steps over its
 * pool. Roller also folds a sum's arithmetic into the record's steps; the
 * profile's record keeps arithmetic in the tree alone, so those steps are left out.
 */
function recordOf(expression: RollExpression, records: readonly RollRecord[]): RollRecordJson {
  const keys = records.map(record => record.parameters.key)
  return {
    expression: nodeOf(expression, keys),
    pools: records.map(record => {
      // A Custom Faces die records the 1-based position of each face; the record holds the face
      const { faces } = record.parameters
      const face = (value: number | string): number | string =>
        faces === undefined || typeof value !== 'number' ? value : (faces[value - 1] ?? value)
      return {
        steps: record.steps.flatMap(step =>
          step.kind === 'rolls' ? [{ ...stepOf(step), pool: step.pool.map(face) }] : []
        )
      }
    })
  }
}

function nodeOf(node: RollExpression, keys: readonly (string | undefined)[]): RecordNode {
  const { value } = node
  switch (node.kind) {
    case 'dice':
      return { kind: 'dice', pool: keys.indexOf(node.key), value }
    case 'number':
      return { kind: 'number', value }
    case 'negate':
      return { kind: 'negate', operand: nodeOf(node.operand, keys), value }
    case 'parenthesis':
      return { kind: 'parenthesis', operand: nodeOf(node.operand, keys), value }
    case 'operation':
      return {
        kind: 'operation',
        operator: node.operator,
        left: nodeOf(node.left, keys),
        right: nodeOf(node.right, keys),
        value
      }
    case 'multiplyTotal':
      return {
        kind: 'multiplyTotal',
        factor: node.factor,
        operand: nodeOf(node.operand, keys),
        value
      }
    case 'group':
      return {
        kind: 'group',
        members: node.members.map(member => nodeOf(member, keys)),
        steps: [
          {
            pool: node.initial,
            origins: node.initial.map(() => null),
            // The group's first step, its members' totals (Section 10.9.2)
            description: node.description ?? 'Total each member'
          },
          ...node.steps.map(stepOf)
        ],
        value
      }
  }
}

type PoolStep = RollStep & { readonly kind: 'rolls' }

function stepOf(step: PoolStep): RecordStep {
  const modifier = modifierOf(step)
  return {
    ...(modifier === undefined ? {} : { modifier }),
    pool: step.pool,
    origins: step.origins,
    ...(step.total === undefined ? {} : { total: step.total }),
    description: step.description
  }
}

/** Roller's name for a modifier, and its notation as written, to the spec's name (Appendix C). */
function modifierOf(step: PoolStep): string | undefined {
  const written = step.notation.toLowerCase()
  switch (step.modifier) {
    case undefined:
      return undefined
    case 'reroll':
      return /^(ro|r(?![r{]))/.test(written) ? 'Reroll Once' : 'Reroll'
    case 'explodeSequence':
      return written === '!i' ? 'Inflation' : written === '!r' ? 'Reduction' : 'Explode Sequence'
    case 'drop':
      return written.startsWith('km') ? 'Keep Middle' : 'Drop'
    case 'count':
      return written.startsWith('s{') || /df/.test(written)
        ? 'Count Successes'
        : written.startsWith('f{')
          ? 'Count Failures'
          : 'Count'
    case 'minus':
      return 'Margin of Success'
    default:
      return MODIFIERS[step.modifier] ?? step.modifier
  }
}

const MODIFIERS: Readonly<Record<string, string>> = {
  cap: 'Cap',
  replace: 'Replace',
  explode: 'Explode',
  explodeOnce: 'Explode Once',
  explodeLimit: 'Explode Limit',
  compound: 'Compound',
  penetrate: 'Penetrate',
  wildDie: 'Wild Die',
  unique: 'Unique',
  keep: 'Keep',
  subtractFailures: 'Subtract Failures',
  deductFailures: 'Deduct Failures',
  marginBelow: 'Margin Below',
  sort: 'Sort'
}
