// The RDN evaluator: runs a parsed notation against a dice source (Section 6).
// A dice source is asked for one die at a time and answers with the face it
// shows, so a roll replays exactly from a list of faces (Section 11.3).
import { RollError } from '../errors'
import type { ExplosionChain } from '../types/modifiers'
import type { DiceNode, DieCore, Expression, GroupNode, Modifier, Notation } from './ast'
import { isTotalPhase } from './check'
import { moduleOf } from './modifiers'
import { type DiceSource, EXPLOSION_LIMIT, type Face, Roller, drawOf, exact, maxOf } from './roller'

export type { DiceSource, DieDraw, Face } from './roller'
export { EXPLOSION_LIMIT, MAX_DRAWS, REROLL_LIMIT, matches } from './roller'

/** One die expression's result. */
export interface DiceOutcome {
  readonly node: DiceNode
  /** The pool as first rolled. */
  readonly initial: readonly Face[]
  /** Each modifier's step, in the order they ran. */
  readonly steps: readonly ModifierStep[]
  /** The pool after every modifier. */
  readonly pool: readonly Face[]
  /** The die expression's total, or null for string faces (Section 4.2). */
  readonly total: number | null
}

/** What one modifier did: the pool before and after it, and the total it left. */
export interface ModifierStep {
  readonly modifier: Modifier
  readonly before: readonly Face[]
  readonly after: readonly Face[]
  readonly total?: number
  readonly replacements?: readonly { readonly from: number; readonly to: number }[]
  readonly explosions?: readonly ExplosionChain[]
}

/** One evaluation of a notation. */
export interface Evaluation {
  readonly total: number | null
  /** Every die expression's outcome, in written order, pool group members included. */
  readonly dice: readonly DiceOutcome[]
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

/** Runs one pool-phase modifier and records its step. */
function runPool(m: Modifier, pool: Face[], core: DieCore, roller: Roller): ModifierStep {
  const before = [...pool]
  const step = moduleOf(m).pool?.(m, pool, { core, draw: drawOf(core), max: maxOf(core), roller })
  return { modifier: m, before, after: [...pool], ...step }
}

/** Runs one total-phase modifier and records its step. */
function runTotal(m: Modifier, pool: Face[], total: number): ModifierStep {
  const before = [...pool]
  const next = exact(moduleOf(m).total?.(m, pool, total) ?? total, 'A total')
  return { modifier: m, before, after: [...pool], total: next }
}

function evaluateDice(node: DiceNode, roller: Roller): DiceOutcome {
  const pool = initialPool(node.core, roller)
  const initial = [...pool]
  const steps: ModifierStep[] = []
  for (const m of node.modifiers) {
    if (!isTotalPhase(m)) steps.push(runPool(m, pool, node.core, roller))
  }
  if (pool.some(face => typeof face === 'string'))
    return { node, initial, steps, pool, total: null }
  const state = {
    total: exact(
      pool.reduce<number>((sum, v) => sum + Number(v), 0),
      'A total'
    )
  }
  for (const m of node.modifiers) {
    if (!isTotalPhase(m)) continue
    const step = runTotal(m, pool, state.total)
    steps.push(step)
    state.total = step.total ?? state.total
  }
  return { node, initial, steps, pool, total: state.total }
}

function evaluateGroup(node: GroupNode, roller: Roller, dice: DiceOutcome[]): number {
  const pool: Face[] = node.members.map(member => evaluateExpression(member, roller, dice))
  const core: DieCore = { type: 'numbered', quantity: pool.length, sides: 0, draw: false }
  const state = { total: 0, counted: false }
  for (const m of node.modifiers) {
    if (m.type === 'count') {
      state.total = runTotal(m, pool, 0).total ?? 0
      state.counted = true
    } else runPool(m, pool, core, roller)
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
