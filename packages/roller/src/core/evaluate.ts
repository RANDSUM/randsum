// The RDN evaluator: runs a parsed notation against a dice source (Section 6).
// A dice source is asked for one die at a time and answers with the face it
// shows, so a roll replays exactly from a list of faces (Section 11.3).
import { RollError } from '../errors'
import type { Condition, DiceNode, DieCore, Expression, GroupNode, Modifier, Notation } from './ast'
import { isTotalPhase } from './check'

/** The die a dice source is asked to roll. */
export interface DieDraw {
  readonly sides: number
  /** A Custom Faces die's faces (Fate, Zero-Bias and Coin dice say which with `alias`). */
  readonly faces?: readonly (number | string)[]
  readonly alias?: 'fate' | 'zero-bias' | 'coin'
}

/** Answers which face a die shows: a position from 1 to `die.sides`. */
export type DiceSource = (die: DieDraw) => number

/** The reference bound on die rolls per notation (Section 9.4). */
export const MAX_DRAWS = 1_000_000
/** Explosions, compounds and Wild Die per die; a geometric die's sequence (Sections 9.1, 9.2). */
export const EXPLOSION_LIMIT = 1000
/** Reroll and Unique attempts per die (Section 9.3). */
export const REROLL_LIMIT = 99

export type Face = number | string

/** One die expression's result. */
export interface DiceOutcome {
  readonly node: DiceNode
  /** The pool after every modifier. */
  readonly pool: readonly Face[]
  /** The die expression's total, or null for string faces (Section 4.2). */
  readonly total: number | null
}

/** One evaluation of a notation. */
export interface Evaluation {
  readonly total: number | null
  /** Every die expression's outcome, in written order, pool group members included. */
  readonly dice: readonly DiceOutcome[]
}

const INFLATION_SIZES: readonly number[] = [4, 6, 8, 10, 12, 20, 100]

function exact(value: number, what: string): number {
  if (!Number.isSafeInteger(value)) {
    throw new RollError(`${what} is not an exact integer (Section 9.4)`)
  }
  return value
}

export function matches(condition: Condition, value: number): boolean {
  switch (condition.op) {
    case '>':
      return value > condition.value
    case '>=':
      return value >= condition.value
    case '<':
      return value < condition.value
    case '<=':
      return value <= condition.value
    default:
      return value === condition.value
  }
}

const anyMatch = (conditions: readonly Condition[], value: Face): boolean =>
  typeof value === 'number' && conditions.some(c => matches(c, value))

/** Index of the lowest (or highest) value, the earliest on a tie (Section 6.5.1). */
function extreme(pool: readonly Face[], end: 'lowest' | 'highest'): number {
  const state = { index: -1, value: 0 }
  pool.forEach((face, i) => {
    const value = Number(face)
    const better = end === 'lowest' ? value < state.value : value > state.value
    if (state.index === -1 || better) {
      state.index = i
      state.value = value
    }
  })
  return state.index
}

function removeExtremes(pool: Face[], end: 'lowest' | 'highest', count: number): void {
  for (const _ of Array.from({ length: Math.min(count, pool.length) })) {
    pool.splice(extreme(pool, end), 1)
  }
}

class Roller {
  private draws = 0

  constructor(private readonly source: DiceSource) {}

  /** One face of a die. */
  face(die: DieDraw): Face {
    this.draws += 1
    if (this.draws > MAX_DRAWS) {
      throw new RollError(`The roll draws more than ${MAX_DRAWS} dice (Section 9.4)`)
    }
    const position = this.source(die)
    if (!Number.isInteger(position) || position < 1 || position > die.sides) {
      throw new RollError(`The dice source answered ${position} for a die of ${die.sides} sides`)
    }
    return die.faces === undefined ? position : (die.faces[position - 1] ?? position)
  }

  number(die: DieDraw): number {
    return Number(this.face(die))
  }

  /**
   * The first `count` values of a shuffled pass of 1..sides, for draw dice
   * (Section 4.4): Fisher-Yates, run only as far as the values drawn, so a pass
   * costs one draw per die however many sides it has.
   */
  pass(sides: number, count: number): number[] {
    const swapped = new Map<number, number>()
    const at = (i: number): number => swapped.get(i) ?? i + 1
    return Array.from({ length: Math.min(count, sides) }, (_, i) => {
      const j = i + this.number({ sides: sides - i }) - 1
      const value = at(j)
      swapped.set(j, at(i))
      return value
    })
  }
}

function drawOf(core: DieCore): DieDraw {
  if (core.type === 'faces') {
    return {
      sides: core.faces.length,
      faces: core.faces,
      ...(core.alias === undefined ? {} : { alias: core.alias })
    }
  }
  return { sides: core.sides }
}

/** The highest face, which the unconditioned explosions trigger on (Section 4.6). */
function maxOf(core: DieCore): number {
  if (core.type !== 'faces') return core.sides
  return core.faces.reduce<number>(
    (max, face) => Math.max(max, Number(face)),
    Number.NEGATIVE_INFINITY
  )
}

function initialPool(core: DieCore, roller: Roller): Face[] {
  const draw = drawOf(core)
  if (core.type === 'geometric') {
    // Each die rolls while it shows its highest face (Section 4.3).
    return Array.from({ length: core.quantity }).flatMap(() => {
      const sequence: number[] = []
      for (;;) {
        const value = roller.number(draw)
        sequence.push(value)
        if (value !== core.sides || sequence.length >= EXPLOSION_LIMIT) return sequence
      }
    })
  }
  if (core.type === 'numbered' && core.draw) {
    const pool: number[] = []
    while (pool.length < core.quantity) {
      for (const value of roller.pass(core.sides, core.quantity - pool.length)) pool.push(value)
    }
    return pool
  }
  return Array.from({ length: core.quantity }, () => roller.face(draw))
}

/** Runs one modifier of the pool phase (Sections 6.4, 6.5). */
function poolModifier(m: Modifier, pool: Face[], core: DieCore, roller: Roller): void {
  const draw = drawOf(core)
  const max = maxOf(core)
  const triggers = (conditions: readonly Condition[] | undefined, value: Face): boolean =>
    conditions === undefined ? value === max : anyMatch(conditions, value)
  const original = pool.length
  switch (m.type) {
    case 'cap': {
      const upper = m.conditions.filter(c => c.op !== '<' && c.op !== '<=')
      const lower = m.conditions.filter(c => c.op === '<' || c.op === '<=')
      pool.forEach((face, i) => {
        const value = Number(face)
        const capped = upper.reduce((v, c) => Math.min(v, c.value), value)
        pool[i] = lower.reduce((v, c) => Math.max(v, c.value), capped)
      })
      return
    }
    case 'replace':
      pool.forEach((face, i) => {
        pool[i] = m.rules.reduce<Face>(
          (value, rule) => (anyMatch([rule.from], value) ? rule.to : value),
          face
        )
      })
      return
    case 'reroll': {
      const rerolled = { dice: 0 }
      pool.forEach((face, i) => {
        if (!anyMatch(m.conditions, face)) return
        if (m.limit !== undefined && rerolled.dice >= m.limit) return
        rerolled.dice += 1
        const value = { face: roller.face(draw), attempts: 1 }
        while (!m.once && anyMatch(m.conditions, value.face) && value.attempts < REROLL_LIMIT) {
          value.face = roller.face(draw)
          value.attempts += 1
        }
        pool[i] = value.face
      })
      return
    }
    case 'unique': {
      // A pool grown past the die's distinct faces cannot be unique (Section 6.5.3).
      const faces = core.type === 'faces' ? core.faces : undefined
      const exempt =
        faces?.some(f => m.except.includes(Number(f))) ?? m.except.some(v => v >= 1 && v <= max)
      const distinct = faces === undefined ? max : new Set(faces).size
      if (!exempt && pool.length > distinct) {
        throw new RollError(
          `${pool.length} dice cannot all differ on a die of ${distinct} faces (Section 6.5.3)`
        )
      }
      pool.forEach((face, i) => {
        const taken = (value: Face): boolean =>
          !m.except.includes(Number(value)) && pool.slice(0, i).includes(value)
        if (!taken(face)) return
        const value = { face, attempts: 0 }
        while (taken(value.face) && value.attempts < REROLL_LIMIT) {
          value.face = roller.face(draw)
          value.attempts += 1
        }
        if (taken(value.face)) {
          throw new RollError(
            'Unique found no unique value within the reroll limit (Section 6.5.3)'
          )
        }
        pool[i] = value.face
      })
      return
    }
    case 'explode':
    case 'explodeLimit': {
      const budget = { left: m.type === 'explodeLimit' ? m.limit : Number.POSITIVE_INFINITY }
      for (const i of Array.from({ length: original }, (_, k) => k)) {
        const chain = { value: pool[i] ?? 0, added: 0 }
        while (
          triggers(m.conditions, chain.value) &&
          chain.added < EXPLOSION_LIMIT &&
          budget.left > 0
        ) {
          chain.value = roller.face(draw)
          pool.push(chain.value)
          chain.added += 1
          budget.left -= 1
        }
      }
      return
    }
    case 'explodeOnce':
      for (const i of Array.from({ length: original }, (_, k) => k)) {
        if (triggers(m.conditions, pool[i] ?? 0)) pool.push(roller.face(draw))
      }
      return
    case 'compound':
    case 'penetrate': {
      const limit = m.depth > 0 ? Math.min(m.depth, EXPLOSION_LIMIT) : EXPLOSION_LIMIT
      pool.forEach((face, i) => {
        if (!triggers(m.conditions, face)) return
        const state = { total: Number(face), rolls: 0 }
        for (;;) {
          const added = roller.number(draw)
          state.total = exact(state.total + (m.type === 'penetrate' ? added - 1 : added), 'A die')
          state.rolls += 1
          if (!triggers(m.conditions, added) || state.rolls >= limit) break
        }
        pool[i] = state.total
      })
      return
    }
    case 'explodeSequence': {
      const sides = core.type === 'faces' ? 0 : core.sides
      const sizes =
        m.sizes === 'inflation'
          ? INFLATION_SIZES.filter(s => s > sides)
          : m.sizes === 'reduction'
            ? INFLATION_SIZES.filter(s => s < sides).reverse()
            : m.sizes
      if (sizes.length === 0) return
      for (const i of Array.from({ length: original }, (_, k) => k)) {
        if (pool[i] !== max) continue
        for (const step of Array.from({ length: sizes.length + EXPLOSION_LIMIT }, (_, k) => k)) {
          const size = sizes[Math.min(step, sizes.length - 1)] ?? 1
          const value = roller.number({ sides: size })
          pool.push(value)
          if (value !== size) break
        }
      }
      return
    }
    case 'wild': {
      const last = pool.length - 1
      const value = pool[last]
      if (value === max) {
        const state = { total: max, rolls: 0 }
        for (;;) {
          const added = roller.number(draw)
          state.total = exact(state.total + added, 'A die')
          state.rolls += 1
          if (added !== max || state.rolls >= EXPLOSION_LIMIT) break
        }
        pool[last] = state.total
      } else if (value === 1) {
        pool.splice(last, 1)
        if (pool.length > 0) pool.splice(extreme(pool, 'highest'), 1)
      }
      return
    }
    case 'drop':
      removeExtremes(pool, m.end, m.count)
      return
    case 'dropWhere': {
      const kept = pool.filter(face => !anyMatch(m.conditions, face))
      pool.length = 0
      for (const face of kept) pool.push(face)
      return
    }
    case 'keep':
      removeExtremes(pool, m.end === 'highest' ? 'lowest' : 'highest', pool.length - m.count)
      return
    case 'keepMiddle':
      removeExtremes(pool, 'lowest', m.count)
      removeExtremes(pool, 'highest', m.count)
      return
    default:
      return
  }
}

/** Runs one modifier of the total phase (Section 6.6); returns the new total. */
function totalModifier(m: Modifier, pool: Face[], total: number): number {
  const numbers = pool.map(Number)
  switch (m.type) {
    case 'count': {
      const upper = m.conditions.filter(c => c.op === '>' || c.op === '>=')
      const lower = m.conditions.filter(c => c.op === '<' || c.op === '<=')
      if (upper.length > 0 && lower.length > 0) {
        // Deduct mode: successes less failures (Section 6.6.2).
        const failures = numbers.filter(v => lower.some(c => matches(c, v))).length
        const successes = numbers.filter(
          v => !lower.some(c => matches(c, v)) && m.conditions.some(c => matches(c, v))
        ).length
        return successes - failures
      }
      return numbers.filter(v => m.conditions.some(c => matches(c, v))).length
    }
    case 'subtractFailures':
      return numbers.reduce((sum, v) => sum + (anyMatch(m.conditions, v) ? -v : v), 0)
    case 'deductFailures':
      return numbers.reduce((sum, v) => sum + (anyMatch(m.conditions, v) ? -1 : v), 0)
    case 'margin':
      return total - m.target
    case 'marginBelow':
      return m.target - total
    case 'sort':
      pool.sort((a, b) => (m.order === 'ascending' ? Number(a) - Number(b) : Number(b) - Number(a)))
      return total
    default:
      return total
  }
}

function evaluateDice(node: DiceNode, roller: Roller): DiceOutcome {
  const pool = initialPool(node.core, roller)
  for (const m of node.modifiers) {
    if (!isTotalPhase(m)) poolModifier(m, pool, node.core, roller)
  }
  if (pool.some(face => typeof face === 'string')) return { node, pool, total: null }
  const state = {
    total: exact(
      pool.reduce<number>((sum, v) => sum + Number(v), 0),
      'A total'
    )
  }
  for (const m of node.modifiers) {
    if (isTotalPhase(m)) state.total = exact(totalModifier(m, pool, state.total), 'A total')
  }
  return { node, pool, total: state.total }
}

function evaluateGroup(node: GroupNode, roller: Roller, dice: DiceOutcome[]): number {
  const pool: Face[] = node.members.map(member => evaluateExpression(member, roller, dice))
  const state = { total: 0, counted: false }
  for (const m of node.modifiers) {
    if (m.type === 'count') {
      state.total = totalModifier(m, pool, 0)
      state.counted = true
    } else
      poolModifier(
        m,
        pool,
        { type: 'numbered', quantity: pool.length, sides: 0, draw: false },
        roller
      )
  }
  return state.counted
    ? state.total
    : exact(
        pool.reduce<number>((s, v) => s + Number(v), 0),
        'A total'
      )
}

function evaluateExpression(e: Expression, roller: Roller, dice: DiceOutcome[]): number {
  switch (e.type) {
    case 'dice': {
      const outcome = evaluateDice(e, roller)
      dice.push(outcome)
      return outcome.total ?? 0
    }
    case 'number':
      return e.value
    case 'unary': {
      const value = evaluateExpression(e.operand, roller, dice)
      return e.op === '-' ? -value : value
    }
    case 'paren':
      return evaluateExpression(e.inner, roller, dice)
    case 'multiplyTotal':
      return exact(evaluateExpression(e.operand, roller, dice) * e.factor, 'A total')
    case 'group':
      return evaluateGroup(e, roller, dice)
    case 'binary': {
      const left = evaluateExpression(e.left, roller, dice)
      const right = evaluateExpression(e.right, roller, dice)
      switch (e.op) {
        case '+':
          return exact(left + right, 'A total')
        case '-':
          return exact(left - right, 'A total')
        case '*':
          return exact(left * right, 'A total')
        default: {
          if (right === 0) throw new RollError(`A divisor of ${e.op} evaluated to 0 (Section 9.5)`)
          const remainder = left % right
          // Truncating division and its remainder (Sections 6.6.5, 6.6.6).
          return e.op === '%' ? remainder : (left - remainder) / right
        }
      }
    }
  }
}

/** Evaluates a parsed notation: one evaluation, or one per repeat (Section 6.8.3). */
export function evaluate(parsed: Notation, source: DiceSource): Evaluation[] {
  const roller = new Roller(source)
  return Array.from({ length: parsed.repeat }, () => {
    const dice: DiceOutcome[] = []
    const value = evaluateExpression(parsed.expression, roller, dice)
    const strings = dice.some(d => d.total === null)
    return { total: strings ? null : value, dice }
  })
}
