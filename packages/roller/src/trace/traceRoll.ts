import type { RollRecord } from '../types'
import type { ExplosionChain } from '../types/modifiers'

export type { ExplosionChain }

/**
 * The subset of RollRecord fields required by traceRoll.
 * Accepts any object that has at least these fields.
 */
export type TraceableRollRecord = Pick<
  RollRecord,
  'initialRolls' | 'rolls' | 'modifierLogs' | 'appliedTotal' | 'total'
>

export type RollTraceStep =
  | {
      kind: 'rolls'
      label: string
      unchanged: readonly number[]
      removed: readonly number[]
      added: readonly number[]
      replacements?: readonly { readonly from: number; readonly to: number }[]
      /** Explosion modifiers: which die triggered which new dice */
      explosions?: readonly ExplosionChain[]
    }
  | { kind: 'divider' }
  | { kind: 'arithmetic'; label: string; display: string }
  | { kind: 'finalRolls'; rolls: readonly number[]; arithmeticDelta: number }

/**
 * Trace-render metadata for the arithmetic ('Scale'-category) modifiers. Kept in sync with the
 * modifier registry by __tests__/trace/arithmeticModifiers.coverage.test.ts.
 */
export const ARITHMETIC_MODIFIERS: Partial<Record<string, { label: string; sign: string }>> = {
  plus: { label: 'Add', sign: '+' },
  minus: { label: 'Subtract', sign: '-' },
  multiply: { label: 'Multiply', sign: '\u00d7' },
  multiplyTotal: { label: 'Multiply total', sign: '\u00d7' },
  integerDivide: { label: 'Integer divide', sign: '\u00f7' },
  modulo: { label: 'Modulo', sign: '%' },
  marginBelow: { label: 'Margin below', sign: '<' }
}

function numVal(opts: Record<string, unknown>, key: string): number | undefined {
  const v = opts[key]
  return typeof v === 'number' ? v : undefined
}

function numArr(opts: Record<string, unknown>, key: string): readonly number[] | undefined {
  const v = opts[key]
  if (Array.isArray(v) && v.every((n): n is number => typeof n === 'number')) return v
  return undefined
}

function formatComparison(opts: Record<string, unknown>): string {
  const parts: string[] = []
  const gt = numVal(opts, 'greaterThan')
  if (gt !== undefined) parts.push(`Greater than ${gt}`)
  const gte = numVal(opts, 'greaterThanOrEqual')
  if (gte !== undefined) parts.push(`At least ${gte}`)
  const lt = numVal(opts, 'lessThan')
  if (lt !== undefined) parts.push(`Less than ${lt}`)
  const lte = numVal(opts, 'lessThanOrEqual')
  if (lte !== undefined) parts.push(`At most ${lte}`)
  // `exact` is a number[] in ComparisonOptions — read it as an array, not a
  // scalar, so exact-match conditions actually render in the trace label.
  const exact = numArr(opts, 'exact')
  if (exact !== undefined && exact.length > 0) parts.push(`Exactly ${exact.join(', ')}`)
  return parts.join(', ')
}

function modifierLabel(modifier: string, options: unknown): string {
  const base = modifier.charAt(0).toUpperCase() + modifier.slice(1)
  if (options !== null && typeof options === 'object') {
    const opts = options as Record<string, unknown>
    if (modifier === 'drop' || modifier === 'keep') {
      const lowest = numVal(opts, 'lowest')
      const highest = numVal(opts, 'highest')
      const parts: string[] = []
      if (lowest !== undefined) parts.push(`Lowest ${lowest}`)
      if (highest !== undefined) parts.push(`Highest ${highest}`)
      if (parts.length > 0) return `${base} ${parts.join(', ')}`
    }
    const comparison = formatComparison(opts)
    if (comparison) return `${base} ${comparison}`
  }
  return base
}

export function formatAsMath(rolls: readonly number[], delta = 0): string {
  const terms = rolls.map((n, i) => {
    if (i === 0) return String(n)
    return n < 0 ? `- ${Math.abs(n)}` : `+ ${n}`
  })
  if (delta > 0) terms.push(`+ ${delta}`)
  if (delta < 0) terms.push(`- ${Math.abs(delta)}`)
  return terms.join(' ')
}

function applyRemove(pool: readonly number[], values: readonly number[]): number[] {
  const result = [...pool]
  for (const val of values) {
    const idx = result.indexOf(val)
    if (idx !== -1) result.splice(idx, 1)
  }
  return result
}

export function traceRoll(record: TraceableRollRecord): readonly RollTraceStep[] {
  const steps: RollTraceStep[] = []
  const current: number[] = [...record.initialRolls]

  steps.push({
    kind: 'rolls',
    label: 'Rolled',
    unchanged: [...current],
    removed: [],
    added: []
  })

  const modifierSteps: RollTraceStep[] = []

  for (const log of record.modifierLogs) {
    const arith = ARITHMETIC_MODIFIERS[log.modifier]
    if (arith) {
      const value = log.options as number
      modifierSteps.push({
        kind: 'arithmetic',
        label: arith.label,
        display: `${arith.sign}${value}`
      })
      continue
    }

    const isSplittable =
      (log.modifier === 'drop' || log.modifier === 'keep') && typeof log.options === 'object'

    if (isSplittable) {
      const opts = log.options as Record<string, unknown>
      const lowest = numVal(opts, 'lowest')
      const highest = numVal(opts, 'highest')
      const base = log.modifier.charAt(0).toUpperCase() + log.modifier.slice(1)

      if (lowest !== undefined && highest !== undefined) {
        const sortedAsc = [...current].sort((a, b) => a - b)
        const lowestRemoved = sortedAsc.slice(0, lowest)
        const afterLowest = applyRemove(current, lowestRemoved)

        const sortedDesc = [...afterLowest].sort((a, b) => b - a)
        const highestRemoved = sortedDesc.slice(0, highest)
        const afterHighest = applyRemove(afterLowest, highestRemoved)

        modifierSteps.push({
          kind: 'rolls',
          label: `${base} Lowest ${lowest}`,
          unchanged: afterLowest,
          removed: lowestRemoved,
          added: []
        })
        modifierSteps.push({
          kind: 'rolls',
          label: `${base} Highest ${highest}`,
          unchanged: afterHighest,
          removed: highestRemoved,
          added: []
        })

        current.length = 0
        current.push(...afterHighest)
        continue
      }
    }

    for (const val of log.removed) {
      const idx = current.indexOf(val)
      if (idx !== -1) current.splice(idx, 1)
    }
    current.push(...log.added)

    const unchanged = [...current]
    for (const val of log.added) {
      const idx = unchanged.indexOf(val)
      if (idx !== -1) unchanged.splice(idx, 1)
    }

    const label = modifierLabel(log.modifier, log.options)
    const step: RollTraceStep & { kind: 'rolls' } = {
      kind: 'rolls',
      label,
      unchanged,
      removed: log.removed,
      added: log.added
    }
    if (log.replacements !== undefined && log.replacements.length > 0) {
      step.replacements = log.replacements
    }
    if (log.explosions !== undefined && log.explosions.length > 0) {
      step.explosions = log.explosions
    }
    modifierSteps.push(step)
  }

  if (modifierSteps.length > 0) {
    steps.push(...modifierSteps)
    // The scalar arithmetic offset between the final dice and the reported total,
    // i.e. everything the total-transforming modifiers (plus/minus, integer
    // divide, modulo, …) contribute beyond the sum of the dice themselves.
    // Deriving it from `appliedTotal - total` was wrong: on a real record both
    // already include the modifier arithmetic, so it was only ever nonzero for
    // subtractive pools (where appliedTotal is the negated total).
    const rollsSum = record.rolls.reduce((acc, cur) => acc + cur, 0)
    const arithmeticDelta = record.total - rollsSum
    steps.push({
      kind: 'finalRolls',
      rolls: record.rolls,
      arithmeticDelta
    })
  }
  return steps
}
