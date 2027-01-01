// Exact values within a rounding function's argument (Section 5.4): `/` divides
// exactly there, so a value is an integer or a fraction in lowest terms, and the
// function makes it an integer. Nothing is rounded before the function rounds.
import { RollError } from '../errors'
import type { BinaryOperator, FunctionName } from './ast'
import { exact } from './roller'

/** A value that is not an integer: `numerator / denominator`, in lowest terms, denominator above 1. */
export interface Fraction {
  readonly numerator: number
  readonly denominator: number
}

/** An integer, or a fraction within a rounding function's argument. */
export type Exact = number | Fraction

function gcd(a: number, b: number): number {
  const pair = { a: Math.abs(a), b: Math.abs(b) }
  while (pair.b !== 0) {
    const rest = pair.a % pair.b
    pair.a = pair.b
    pair.b = rest
  }
  return pair.a
}

const parts = (value: Exact): Fraction =>
  typeof value === 'number' ? { numerator: value, denominator: 1 } : value

/** `numerator / denominator` in lowest terms, an integer when it is one. */
function reduce(numerator: number, denominator: number): Exact {
  const sign = denominator < 0 ? -1 : 1
  const divisor = gcd(numerator, denominator) || 1
  const n = exact((sign * numerator) / divisor, 'A total')
  const d = exact((sign * denominator) / divisor, 'A total')
  return d === 1 ? n : { numerator: n, denominator: d }
}

/** The quotient rounded toward zero, as `//` takes it (Section 5.3). */
function truncated(value: Fraction): number {
  const remainder = value.numerator % value.denominator
  return (value.numerator - remainder) / value.denominator
}

/** One arithmetic operation, exactly: `/` may give a fraction, the rest integers from integers. */
export function operate(op: BinaryOperator, left: Exact, right: Exact): Exact {
  const a = parts(left)
  const b = parts(right)
  const times = (x: number, y: number): number => exact(x * y, 'A total')
  switch (op) {
    case '+':
      return reduce(
        exact(times(a.numerator, b.denominator) + times(b.numerator, a.denominator), 'A total'),
        times(a.denominator, b.denominator)
      )
    case '-':
      return reduce(
        exact(times(a.numerator, b.denominator) - times(b.numerator, a.denominator), 'A total'),
        times(a.denominator, b.denominator)
      )
    case '*':
      return reduce(times(a.numerator, b.numerator), times(a.denominator, b.denominator))
    default: {
      if (b.numerator === 0) {
        throw new RollError(`A divisor of ${op} evaluated to 0 (Sections 5.3, 5.4, 10.4)`)
      }
      const quotient = reduce(times(a.numerator, b.denominator), times(a.denominator, b.numerator))
      if (op === '/') return quotient
      // Truncating division and its remainder (Section 5.3).
      const whole = truncated(parts(quotient))
      return op === '//' ? whole : operate('-', left, operate('*', right, whole))
    }
  }
}

/** A function's value, an integer (Section 5.4). Halfway rounds away from zero. */
export function applyFunction(name: FunctionName, value: Exact): number {
  const { numerator: n, denominator: d } = parts(value)
  switch (name) {
    case 'floor':
      return floorDiv(n, d)
    case 'ceil':
      return -floorDiv(-n, d)
    case 'round': {
      const whole = floorDiv(2 * Math.abs(n) + d, 2 * d)
      return n < 0 ? -whole : whole
    }
    case 'abs':
      return Math.abs(n / d)
  }
}

/** The greatest integer not above `n / d`, for a positive `d`, without floating point. */
function floorDiv(n: number, d: number): number {
  const remainder = ((n % d) + d) % d
  return (n - remainder) / d
}

/** The value as a number, for a node whose value is an integer. */
export function whole(value: Exact): number {
  return typeof value === 'number' ? value : truncated(value)
}
