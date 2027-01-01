// How a parsed notation reads as roll records: one record per die expression,
// each with the arithmetic that acts on it alone (`4d6+3`, `2*1d6`), as the
// options object writes it. Notation whose arithmetic a signed sum of such
// records cannot hold (parentheses, a pool group, `1d6*1d6`) keeps its
// expression: its records hold the dice alone and the expression totals them.
import type { DiceNode, Expression } from './ast'
import type { OptionKey } from './modifiers/types'

/** One arithmetic step on a die expression's total, in the order it runs. */
export interface ArithmeticStep {
  readonly option: Extract<OptionKey, 'plus' | 'minus' | 'multiply' | 'integerDivide' | 'modulo'>
  readonly value: number
}

/** A die expression as a record: its sign and the arithmetic on it. */
export interface PoolLayout {
  readonly node: DiceNode
  readonly subtract: boolean
  readonly arithmetic: readonly ArithmeticStep[]
}

/** The value of an expression with no dice, or undefined when it has dice. */
function constant(e: Expression): number | undefined {
  switch (e.type) {
    case 'number':
      return e.value
    case 'unary': {
      const value = constant(e.operand)
      return value === undefined ? undefined : e.op === '-' ? -value : value
    }
    case 'binary': {
      const left = constant(e.left)
      const right = constant(e.right)
      if (left === undefined || right === undefined) return undefined
      switch (e.op) {
        case '+':
          return left + right
        case '-':
          return left - right
        case '*':
          return left * right
        default: {
          if (right === 0) return undefined
          const remainder = left % right
          return e.op === '%' ? remainder : (left - remainder) / right
        }
      }
    }
    default:
      return undefined
  }
}

type Scale = { readonly option: 'multiply' | 'integerDivide' | 'modulo'; readonly value: number }

const SCALES: Readonly<Record<string, Scale['option']>> = {
  '*': 'multiply',
  '//': 'integerDivide',
  '%': 'modulo'
}

/** A die expression with the scaling written on it (`1d6*2//3`, `2*1d6`). */
function scaled(e: Expression): { node: DiceNode; scales: Scale[] } | undefined {
  if (e.type === 'dice') return { node: e, scales: [] }
  if (e.type !== 'binary') return undefined
  const option = SCALES[e.op]
  if (option === undefined) return undefined
  const right = constant(e.right)
  const left = right === undefined ? undefined : scaled(e.left)
  if (left !== undefined && right !== undefined) {
    const last = left.scales.at(-1)
    // `1d6*2*3` multiplies by 6, and `3d6//2//2` divides by 4.
    if ((option === 'multiply' || option === 'integerDivide') && last?.option === option) {
      return {
        node: left.node,
        scales: [...left.scales.slice(0, -1), { option, value: last.value * right }]
      }
    }
    // The options object holds each scale once.
    if (left.scales.some(scale => scale.option === option)) return undefined
    return { node: left.node, scales: [...left.scales, { option, value: right }] }
  }
  // A number before the die multiplies it: `2*1d6`.
  const factor = e.op === '*' ? constant(e.left) : undefined
  const inner = factor === undefined ? undefined : scaled(e.right)
  return factor === undefined || inner === undefined || inner.scales.length > 0
    ? undefined
    : { node: inner.node, scales: [{ option: 'multiply', value: factor }] }
}

type Term =
  | { readonly kind: 'number'; readonly value: number }
  | {
      readonly kind: 'pool'
      readonly subtract: boolean
      readonly node: DiceNode
      readonly scales: Scale[]
    }

/** The signed terms of a sum, or undefined when a term is not a scaled die or a number. */
function terms(e: Expression, negative: boolean): Term[] | undefined {
  const value = constant(e)
  if (value !== undefined) return [{ kind: 'number', value: negative ? -value : value }]
  if (e.type === 'binary' && (e.op === '+' || e.op === '-')) {
    const left = terms(e.left, negative)
    const right = terms(e.right, e.op === '-' ? !negative : negative)
    return left === undefined || right === undefined ? undefined : [...left, ...right]
  }
  if (e.type === 'unary') return terms(e.operand, e.op === '-' ? !negative : negative)
  const pool = scaled(e)
  return pool === undefined ? undefined : [{ kind: 'pool', subtract: negative, ...pool }]
}

/**
 * The records a notation's expression reads as, or undefined when it keeps its
 * expression. A number added or subtracted joins the nearest added die
 * expression before it, or else the first after it.
 */
export function layout(e: Expression): PoolLayout[] | undefined {
  const list = terms(e, false)
  if (list === undefined) return undefined
  const pools = list.flatMap(term => (term.kind === 'pool' ? [term] : []))
  const added = new Map<DiceNode, number>()
  const loose = { value: 0 }
  list.forEach((term, i) => {
    if (term.kind === 'pool') return
    const before = list
      .slice(0, i)
      .reverse()
      .find(t => t.kind === 'pool' && !t.subtract)
    const after = list.slice(i + 1).find(t => t.kind === 'pool' && !t.subtract)
    const host = before ?? after
    if (host?.kind === 'pool') added.set(host.node, (added.get(host.node) ?? 0) + term.value)
    else loose.value += term.value
  })
  if (pools.length === 0 || loose.value !== 0) return undefined
  return pools.map(pool => {
    const sum = added.get(pool.node) ?? 0
    const offset: ArithmeticStep[] =
      sum > 0 ? [{ option: 'plus', value: sum }] : sum < 0 ? [{ option: 'minus', value: -sum }] : []
    return { node: pool.node, subtract: pool.subtract, arithmetic: [...pool.scales, ...offset] }
  })
}

/** Runs a record's arithmetic on its die expression's total. */
export function applyArithmetic(total: number, steps: readonly ArithmeticStep[]): number {
  return steps.reduce((value, step) => {
    switch (step.option) {
      case 'plus':
        return value + step.value
      case 'minus':
        return value - step.value
      case 'multiply':
        return value * step.value
      case 'integerDivide': {
        const remainder = value % step.value
        return (value - remainder) / step.value
      }
      default:
        return value % step.value
    }
  }, total)
}

/**
 * The die expressions a sum subtracts, for a notation that keeps its expression:
 * `-1d6+2` and `-(1d6+2)` subtract their 1d6.
 */
export function subtracted(e: Expression, negative = false): Set<DiceNode> {
  switch (e.type) {
    case 'dice':
      return negative ? new Set([e]) : new Set()
    case 'unary':
      return subtracted(e.operand, e.op === '-' ? !negative : negative)
    case 'paren':
      return subtracted(e.inner, negative)
    case 'binary':
      return e.op === '+' || e.op === '-'
        ? new Set([
            ...subtracted(e.left, negative),
            ...subtracted(e.right, e.op === '-' ? !negative : negative)
          ])
        : // Exact `/`, inside floor, ceil or round: the quotient keeps its dividend's sign
          e.op === '/'
          ? subtracted(e.left, negative)
          : new Set()
    case 'function':
      // floor, ceil and round keep their argument's sign. abs has none of its own, so its
      // dice count as the sign outside it: all subtracted when it is, none otherwise.
      return e.name === 'abs'
        ? negative
          ? new Set([...subtracted(e.argument), ...subtracted(e.argument, true)])
          : new Set()
        : subtracted(e.argument, negative)
    default:
      return new Set()
  }
}
