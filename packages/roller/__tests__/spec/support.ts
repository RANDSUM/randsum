/**
 * Helpers for the tests that back the spec's claims. Each such test cites the
 * claims it checks in its title, as `[6.5.2#4]`; `@randsum/notation-spec`'s
 * `claims/v1.0.0.json` lists every claim and `coverage.test.ts` fails on any claim nothing backs.
 */
import { expect } from 'bun:test'
import { roll } from '../../src/roll'
import type { DiceNotation, RandomFn, RollerRollResult } from '../../src'
import { isDiceNotation, validateNotation } from '../../src/validate'
import { LEXICON } from '../../src/core/lexicon.generated'
import { TEXT } from '../../src/core/modifiers'
import type { ModifierOptions } from '../../src/notation/types'

type OptionKey = keyof ModifierOptions

/**
 * A random source that makes each die show the given value. A value `v` on an
 * `S`-sided draw is fed as the middle of the interval the roller maps to `v`.
 * A draw is a value (on `sides`-sided dice) or a `[value, sides]` pair, for a
 * notation whose dice differ in size.
 */
export function queue(
  sides: number,
  draws: readonly (number | readonly [number, number])[]
): RandomFn & { readonly calls: () => number } {
  const state = { i: 0 }
  const fn = (): number => {
    const draw = draws[state.i]
    state.i += 1
    if (draw === undefined) throw new Error(`queue exhausted after ${draws.length} draws`)
    const [value, size] = typeof draw === 'number' ? [draw, sides] : draw
    return (value - 1 + 0.5) / size
  }
  return Object.assign(fn, { calls: () => state.i })
}

const FATE = [-1, 0, 1]
const FATE_2 = [-2, -1, 0, 1, 2]

/** The die size and the 1-based face index of each value, for the notation's first die. */
function dieOf(notation: string): { sides: number; index: (v: number) => number } {
  const plain = { index: (v: number): number => v }
  // The first die: past any opening parenthesis, brace, function name or unary sign.
  const n = notation.trim().replace(/^(?:[a-z]+\(|[\s({])+/i, '')
  if (/^[+-]?\d*dc/i.test(n)) return { sides: 2, index: v => v + 1 }
  if (/^[+-]?\d*dF\.2/i.test(n)) return { sides: 5, index: v => FATE_2.indexOf(v) + 1 }
  if (/^[+-]?\d*dF/i.test(n)) return { sides: 3, index: v => FATE.indexOf(v) + 1 }
  const zero = /^[+-]?\d*z(\d+)/i.exec(n)
  if (zero) return { sides: Number(zero[1]), index: v => v + 1 }
  if (/^[+-]?\d*d%/i.test(n)) return { sides: 100, ...plain }
  const faces = /^[+-]?\d*d\{([^}]*)\}/i.exec(n)?.[1]
  if (faces !== undefined) return { sides: faces.split(',').length, ...plain }
  const sides = /^[+-]?\d*(?:dd|d|g)(\d+)/i.exec(n)?.[1]
  return { sides: sides === undefined ? 6 : Number(sides), ...plain }
}

export interface Outcome {
  /** The pool of the first die expression. */
  readonly pool: readonly (number | string)[]
  /** Every die expression's pool, in written order. */
  readonly pools: readonly (readonly (number | string)[])[]
  readonly total: number | null
  readonly result: RollerRollResult
}

function outcome(result: RollerRollResult): Outcome {
  const pools = result.rolls.map(r => (r.customResults ?? r.rolls) as readonly (number | string)[])
  return { pool: pools[0] ?? [], pools, total: result.total, result }
}

/**
 * Rolls `notation` with its dice showing `values` in the order they are drawn
 * (initial rolls first, then every further roll a modifier makes).
 */
export function rolled(
  notation: string,
  values: readonly (number | readonly [number, number])[]
): Outcome {
  const { sides, index } = dieOf(notation)
  const draws = values.map(v => (typeof v === 'number' ? index(v) : v))
  return outcome(roll(notation as DiceNotation, { randomFn: queue(sides, draws) }))
}

/** Rolls `notation` at random. */
export function rolledAtRandom(notation: string): Outcome {
  return outcome(roll(notation as DiceNotation))
}

/**
 * The notation is an error: roll() throws, and throws before it draws a single
 * random number (Section 9.5).
 */
export function expectRejected(notation: string): void {
  const random = queue(6, [])
  expect(
    () => roll(notation as DiceNotation, { randomFn: random }),
    `${JSON.stringify(notation)} should be rejected`
  ).toThrow()
  expect(random.calls(), `${JSON.stringify(notation)} should be rejected before rolling`).toBe(0)
}

/** The notation fails to validate as well as to roll. */
export function expectInvalid(notation: string): void {
  expectRejected(notation)
  expect(isDiceNotation(notation), `${JSON.stringify(notation)} should not validate`).toBe(false)
}

/** The notation is valid: it validates and rolls. */
export function expectAccepted(notation: string): void {
  const validation = validateNotation(notation)
  expect(validation.valid, `${JSON.stringify(notation)} should validate`).toBe(true)
  expect(() => roll(notation as DiceNotation)).not.toThrow()
}

/** Two notations roll the same pools and total on the same dice. */
export function expectSameRoll(
  a: string,
  b: string,
  values: readonly (number | readonly [number, number])[]
): void {
  const left = rolled(a, values)
  const right = rolled(b, values)
  expect(left.pools).toEqual(right.pools)
  expect(left.total).toBe(right.total)
}

/** Options keys whose feature is arithmetic (Section 5.3), not a modifier of Appendix B. */
const ARITHMETIC_KEYS: ReadonlySet<OptionKey> = new Set([
  'plus',
  'multiply',
  'integerDivide',
  'modulo'
])

/** A section number as numbers, so `8.10` sorts after `8.9`. */
const sectionKey = (section: string): number[] => section.split('.').map(Number)

function bySection(a: string, b: string): number {
  const [x, y] = [sectionKey(a), sectionKey(b)]
  const at = (list: number[], i: number): number => list[i] ?? -1
  const i = Array.from({ length: Math.max(x.length, y.length) }, (_, n) => n).find(
    n => at(x, n) !== at(y, n)
  )
  return i === undefined ? 0 : at(x, i) - at(y, i)
}

/**
 * Every options key roller takes, with the section of the spec that defines its
 * feature (the lexicon's Appendix B records), in the spec's order: the modifiers
 * by section, then the arithmetic operators a record lists (Section 5.3). A key
 * names its feature in camel case (`explodeLimit` is Explode Limit); `minus` is
 * Margin of Success, the options object's form of it.
 */
export const RANDSUM_MODIFIERS: readonly { readonly name: OptionKey; readonly section: string }[] =
  (Object.keys(TEXT) as OptionKey[])
    .map(name => {
      if (ARITHMETIC_KEYS.has(name)) return { name, section: '5.3' }
      const feature =
        name === 'minus'
          ? 'Margin of Success'
          : name.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase())
      const record = LEXICON.features.find(f => f.name === feature)
      if (record === undefined) throw new Error(`No lexicon feature for ${name}`)
      return { name, section: record.section }
    })
    .sort((a, b) =>
      ARITHMETIC_KEYS.has(a.name) !== ARITHMETIC_KEYS.has(b.name)
        ? ARITHMETIC_KEYS.has(a.name)
          ? 1
          : -1
        : bySection(a.section, b.section)
    )
