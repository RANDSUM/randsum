import { describe, expect, test } from 'bun:test'
import { roll } from '../../src'
import { createReplayRandom, createSeededRandom } from '../../src/random'
import type { DiceNotation, RollExpression, RollRecord, RollStep } from '../../src'

type PoolStep = RollStep & { readonly kind: 'rolls' }

const replay = (notation: string, draws: number[]): ReturnType<typeof roll> =>
  roll(notation as DiceNotation, { randomFn: createReplayRandom(draws) })

/** Each pool step's dice follow from the step before through its origins. */
function checkSteps(
  initial: readonly number[],
  steps: readonly PoolStep[],
  last: readonly number[]
): void {
  const state = { before: initial }
  for (const step of steps) {
    expect(step.origins).toHaveLength(step.pool.length)
    const positions = step.origins.filter((at): at is number => at !== null)
    // Every position names a die of the pool before, and none twice
    expect(new Set(positions).size).toBe(positions.length)
    for (const at of positions) expect(at).toBeLessThan(state.before.length)
    // A die whose value changed is a replacement or a compounding explosion
    const changed = step.origins.flatMap((at, i) =>
      at !== null && state.before[at] !== step.pool[i] ? [step.pool[i] ?? 0] : []
    )
    const accounted = [
      ...(step.replacements ?? []).map(r => r.to),
      ...(step.explosions ?? []).flatMap(e => (e.to === undefined ? [] : [e.to]))
    ]
    for (const value of changed) expect(accounted).toContain(value)
    state.before = step.pool
  }
  expect(state.before).toEqual(last)
}

function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0)
}

/** A die expression's value: its last total-setting step, else the sum of its dice. */
function diceValue(record: RollRecord): number {
  const pools = record.steps.filter((s): s is PoolStep => s.kind === 'rolls')
  const setting = pools.findLast(s => s.total !== undefined)
  return setting?.total ?? sum(record.rolls)
}

/** A node's value as a number: a fraction divided out. */
function numeric(value: RollExpression['value']): number {
  if (value === null) return 0
  return typeof value === 'number' ? value : value.numerator / value.denominator
}

/** Rounds halfway away from zero, as `round` does (RDN 5.4). */
const half = (x: number): number => Math.sign(x) * Math.round(Math.abs(x))

const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b))

/** Every node's value follows from its children's, and every die expression from its record. */
function checkExpression(e: RollExpression, records: readonly RollRecord[]): void {
  switch (e.kind) {
    case 'dice': {
      const record = records.find(r => r.parameters.key === e.key)
      if (record === undefined) throw new Error(`no record ${e.key}`)
      expect(e.value).toBe(diceValue(record))
      const pools = record.steps.filter((s): s is PoolStep => s.kind === 'rolls')
      expect(pools[0]?.pool).toEqual(record.initialRolls)
      checkSteps(record.initialRolls, pools.slice(1), record.rolls)
      return
    }
    case 'number':
      expect(e.value).toBe(Number(e.notation.replace(/\[.*\]$/, '')))
      return
    case 'negate':
      checkExpression(e.operand, records)
      expect(e.value).toBe(-(e.operand.value ?? 0))
      return
    case 'parenthesis':
      checkExpression(e.operand, records)
      expect(e.value).toBe(e.operand.value)
      return
    case 'function': {
      checkExpression(e.operand, records)
      const x = numeric(e.operand.value)
      const value = { floor: Math.floor, ceil: Math.ceil, abs: Math.abs, round: half }[e.name](x)
      expect(e.value).toBe(value)
      return
    }
    case 'operation': {
      checkExpression(e.left, records)
      checkExpression(e.right, records)
      const l = numeric(e.left.value)
      const r = numeric(e.right.value)
      const value = {
        '+': l + r,
        '-': l - r,
        '*': l * r,
        '/': l / r,
        '//': Math.trunc(l / r),
        '%': l % r
      }[e.operator]
      expect(numeric(e.value)).toBeCloseTo(value, 9)
      // A fraction is in lowest terms, with a denominator above 1 (RDN C3.1)
      if (typeof e.value === 'object' && e.value !== null) {
        expect(e.value.denominator).toBeGreaterThan(1)
        expect(gcd(e.value.numerator, e.value.denominator)).toBe(1)
      }
      return
    }
    case 'group': {
      for (const m of e.members) checkExpression(m, records)
      expect(e.initial).toEqual(e.members.map(m => (typeof m.value === 'number' ? m.value : 0)))
      const last = e.steps.at(-1)
      checkSteps(e.initial, e.steps, last?.pool ?? [...e.initial])
      const setting = e.steps.findLast(s => s.total !== undefined)
      expect(e.value).toBe(setting?.total ?? sum(last?.pool ?? e.initial))
    }
  }
}

const NOTATIONS = [
  '4d6L+3',
  '(1d8+4)*2',
  '-(1d6+2)',
  '1d8-1d4+2',
  '2*1d6',
  '1d6*1d6',
  'floor((1d20-10)/2)',
  'round(1d6/4)+ceil(2d6/3)',
  'abs(1d6-4)*2',
  '{floor(1d6/2),1d4}K',
  '6d10#{>=7,10*2}',
  '3d6//2',
  '10d6%7',
  '{4d6,3d8}K',
  '{1d20,1d20}kl',
  '{1d20+5,2d10}#{>=10}',
  '{3d6,3d6,3d6}L',
  '4d6R{<3}',
  '4d6ro{1}',
  '3d6!',
  '3d6!!',
  '3d6!p',
  '3d6!o',
  '3d6!2',
  '3d6!s{8,10}',
  '2d6!i',
  '5d6W',
  '6d6U',
  '4d6C{>5}',
  '4d6V{1=6}',
  '4d6KM',
  '5d10S{7}',
  '5d10S{7,1}',
  '10d6sf{<3}',
  '10d6df{1}',
  '1d20ms{15}',
  '1d20ms{<12}',
  '6d6sa',
  '6d6sd',
  '4dF',
  'z6',
  '3dc',
  '3DD6',
  '4d6Lx3',
  '2d20H+5[attack]'
]

describe('roll records are complete', () => {
  test.each(NOTATIONS)('%s: the expression reaches the total through the records', notation => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const result = roll(notation as DiceNotation, { randomFn: createSeededRandom(seed) })
      const evaluations = result.evaluations ?? [
        { rolls: result.rolls, expression: result.expressions[0], total: result.total }
      ]
      expect(result.expressions).toHaveLength(evaluations.length)
      for (const evaluation of evaluations) {
        if (evaluation.expression === undefined) throw new Error('no expression')
        expect(evaluation.expression.notation).toBe(notation.replace(/x\d+$/, ''))
        expect(evaluation.expression.value).toBe(evaluation.total)
        checkExpression(evaluation.expression, evaluation.rolls)
      }
    }
  })

  test('the earliest of tied dice is the one a drop removes', () => {
    const [record] = replay('3d6L', [1, 3, 1]).rolls
    const drop = record?.steps[1]
    expect(drop).toMatchObject({ pool: [3, 1], origins: [1, 2] })
  })

  test('a reroll changes a die in place', () => {
    const [record] = replay('3d6R{1}', [1, 4, 1, 5, 6]).rolls
    expect(record?.steps[1]).toMatchObject({ pool: [5, 4, 6], origins: [0, 1, 2] })
  })

  test('an explosion adds dice at the end', () => {
    const [record] = replay('2d6!', [6, 2, 3]).rolls
    expect(record?.steps[1]).toMatchObject({ pool: [6, 2, 3], origins: [0, 1, null] })
  })

  test('a sort moves dice and keeps tied dice in order', () => {
    const [record] = replay('4d6sa', [4, 1, 4, 2]).rolls
    expect(record?.steps[1]).toMatchObject({ pool: [1, 2, 4, 4], origins: [1, 3, 0, 2] })
  })

  test('a count step records the count', () => {
    const [record] = replay('5d10S{7}', [6, 8, 2, 8, 5]).rolls
    expect(record?.steps[1]).toMatchObject({ total: 2 })
  })

  test('a pool group records which member its Keep removed', () => {
    const result = replay('{4d6,3d8}K', [6, 5, 1, 4, 1, 8, 4])
    expect(result.expressions[0]).toMatchObject({
      kind: 'group',
      initial: [16, 13],
      steps: [{ modifier: 'keep', pool: [16], origins: [0] }],
      value: 16
    })
  })

  test('parentheses and multiplication show how the die reached the total', () => {
    const result = replay('(1d8+4)*2', [1])
    expect(result.total).toBe(10)
    expect(result.expressions[0]).toMatchObject({
      kind: 'operation',
      operator: '*',
      description: 'Multiply by 2',
      value: 10,
      left: {
        kind: 'parenthesis',
        value: 5,
        operand: { kind: 'operation', operator: '+', left: { kind: 'dice', value: 1 } }
      }
    })
  })

  test('a subtracted die expression shows its sign', () => {
    const result = replay('1d8-1d4+2', [5, 3])
    expect(result.expressions[0]).toMatchObject({
      kind: 'operation',
      operator: '+',
      value: 4,
      left: { kind: 'operation', operator: '-', description: 'Subtract 1d4', value: 2 }
    })
  })

  test('a repeat names the dice of each evaluation by keys of their own', () => {
    const result = roll('(1d8+4)*2x3', { randomFn: createSeededRandom(4) })
    const keys = result.rolls.map(r => r.parameters.key)
    expect(keys).toEqual(['Roll 1', 'Roll 1 (2)', 'Roll 1 (3)'])
    for (const expression of result.expressions) checkExpression(expression, result.rolls)
  })

  test('a wild 1 removes itself and the highest die, whatever their values', () => {
    const [record] = replay('3d6W', [1, 4, 1]).rolls
    expect(record?.steps[1]).toMatchObject({ pool: [1], origins: [0] })
  })

  test('each argument has its expression', () => {
    const result = roll('1d6', '2d8+1', { randomFn: createSeededRandom(3) })
    expect(result.expressions.map(e => e.notation)).toEqual(['1d6', '2d8+1'])
    expect(sum(result.expressions.map(e => (typeof e.value === 'number' ? e.value : 0)))).toBe(
      result.total ?? Number.NaN
    )
  })
})
