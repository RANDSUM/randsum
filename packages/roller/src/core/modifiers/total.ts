// The total phase (Section 6.6): Count, the failure counts, the margins and Sort.
import type { ComparisonOptions, CountOptions } from '../../notation/types'
import type { Condition } from '../ast'
import { anyMatch, matches } from '../roller'
import { type ModifierModule, comparison } from './types'
import type { OptionText } from './types'
import { formatComparisonNotation, showing } from './words'

export const count: ModifierModule<'count'> = {
  features: ['Count', 'Count Successes', 'Count Failures'],
  types: ['count'],
  option: () => 'count',
  total: (m, pool) => {
    const upper = m.conditions.filter(c => c.op === '>' || c.op === '>=')
    const lower = m.conditions.filter(c => c.op === '<' || c.op === '<=')
    const deduct = upper.length > 0 && lower.length > 0
    // The largest weight among the conditions a value matches, 0 for none (Section 8.8.1).
    const hit = (conditions: readonly Condition[], value: number): number =>
      conditions.reduce((most, c) => (matches(c, value) ? Math.max(most, c.weight ?? 1) : most), 0)
    // What each face counts (Deduct mode: a failure takes its weight away, Section
    // 8.8.1), worked out once per face value, so a large pool is one lookup a die
    const worth = new Map<number, number>()
    const countOf = (value: number): number => {
      const known = worth.get(value)
      if (known !== undefined) return known
      const failed = deduct ? hit(lower, value) : 0
      const counted = failed > 0 ? -failed : hit(m.conditions, value)
      worth.set(value, counted)
      return counted
    }
    return pool.reduce<number>((count, face) => count + countOf(Number(face)), 0)
  },
  toOptions: (m, current) => {
    // Foundry's `cs>7` is the options object's `>=8`, and `cf<2` its `<=1`.
    const deduct =
      m.conditions.some(c => c.op === '>' || c.op === '>=') &&
      m.conditions.some(c => c.op === '<' || c.op === '<=')
    const foundry = deduct && /^c[sf]/i.test(m.text)
    const conditions = foundry
      ? m.conditions.map(c =>
          c.op === '>'
            ? { op: '>=' as const, value: c.value + 1 }
            : c.op === '<'
              ? { op: '<=' as const, value: c.value - 1 }
              : c
        )
      : m.conditions
    const options: CountOptions = comparison(conditions, current as CountOptions | undefined)
    if (deduct) options.deduct = true
    const weights = [
      ...new Set(conditions.flatMap(c => ((c.weight ?? 1) > 1 ? [c.weight ?? 1] : [])))
    ]
      .sort((a, b) => a - b)
      .map(weight => ({ ...comparison(conditions.filter(c => c.weight === weight)), weight }))
    if (weights.length > 0) options.weights = weights
    return options
  }
}

export const failures: ModifierModule<'subtractFailures' | 'deductFailures'> = {
  features: ['Subtract Failures', 'Deduct Failures'],
  types: ['subtractFailures', 'deductFailures'],
  option: m => m.type,
  total: (m, pool) =>
    pool
      .map(Number)
      .reduce(
        (sum, v) =>
          sum + (anyMatch(m.conditions, v) ? (m.type === 'subtractFailures' ? -v : -1) : v),
        0
      ),
  toOptions: (m, current) => comparison(m.conditions, current as ComparisonOptions | undefined)
}

export const margin: ModifierModule<'margin' | 'marginBelow'> = {
  features: ['Margin of Success', 'Margin Below'],
  types: ['margin', 'marginBelow'],
  // Margin of Success is the options object's minus.
  option: m => (m.type === 'margin' ? 'minus' : 'marginBelow'),
  total: (m, _pool, total) => (m.type === 'margin' ? total - m.target : m.target - total),
  // Margins written twice add up (Section 6.9).
  toOptions: (m, current) => (typeof current === 'number' ? current : 0) + m.target
}

export const sort: ModifierModule<'sort'> = {
  features: ['Sort'],
  types: ['sort'],
  option: () => 'sort',
  total: (m, pool, total) => {
    pool.sort((a, b) => (m.order === 'ascending' ? Number(a) - Number(b) : Number(b) - Number(a)))
    return total
  },
  toOptions: m => (m.order === 'ascending' ? 'asc' : 'desc')
}

export const countText: OptionText<CountOptions> = {
  category: 'Reinterpret',
  notation: options => {
    const parts: string[] = []

    if (options.exact?.length) {
      parts.push(...options.exact.map(n => `=${n}`))
    }
    if (options.greaterThanOrEqual !== undefined) {
      parts.push(`>=${options.greaterThanOrEqual}`)
    }
    if (options.greaterThan !== undefined) {
      parts.push(`>${options.greaterThan}`)
    }
    if (options.lessThanOrEqual !== undefined) {
      parts.push(`<=${options.lessThanOrEqual}`)
    }
    if (options.lessThan !== undefined) {
      parts.push(`<${options.lessThan}`)
    }

    if (parts.length === 0) return undefined

    // A weighted condition is written once, with its weight (RDN 8.8.1).
    for (const { weight, ...conditions } of options.weights ?? []) {
      for (const part of countText
        .notation?.({ ...conditions })
        ?.slice(2, -1)
        .split(',') ?? []) {
        const at = parts.indexOf(part)
        if (at >= 0) parts[at] = `${part}*${weight}`
        // A narrower bound than the list's own (`>=9*2` beside `>=7`) follows it
        else
          parts.splice(
            parts.findLastIndex(p => p.startsWith(part.replace(/\d.*/, ''))) + 1 || parts.length,
            0,
            `${part}*${weight}`
          )
      }
    }
    return `#{${parts.join(',')}}`
  },
  describe: options => {
    // RDN Section 10.9.2: with deduct, `<=` and `<` are the failures taken off
    const { deduct, lessThan, lessThanOrEqual, weights, ...successes } = options
    // Each weight above 1, ascending: `, dice showing 10 counting 2 each` (RDN 10.9.2).
    const weighted = (weights ?? [])
      .map(({ weight, ...w }) => `, dice ${showing(w)} counting ${weight} each`)
      .join('')
    if (!deduct) {
      const which = showing(options)
      return which === '' ? [] : [`Count dice ${which}${weighted}`]
    }
    const failures = showing({
      ...(lessThan === undefined ? {} : { lessThan }),
      ...(lessThanOrEqual === undefined ? {} : { lessThanOrEqual })
    })
    const counted = showing(successes)
    return [`Count dice ${counted}, less dice ${failures}${weighted}`]
  }
}

export const subtractFailuresText: OptionText<ComparisonOptions> = {
  category: 'Reinterpret',
  notation: options => `sf{${formatComparisonNotation(options).join(',')}}`,
  describe: options => [`Subtract dice ${showing(options)} from the total`]
}

export const deductFailuresText: OptionText<ComparisonOptions> = {
  category: 'Reinterpret',
  notation: options => `df{${formatComparisonNotation(options).join(',')}}`,
  describe: options => [`Count each die ${showing(options)} as -1`]
}

export const marginBelowText: OptionText<number> = {
  category: 'Scale',
  notation: options => `ms{<${options}}`,
  describe: options => [`Subtract the total from ${options}`]
}

export const sortText: OptionText<'asc' | 'desc'> = {
  category: 'Order',
  notation: options => {
    return options === 'desc' ? 'sd' : 'sa'
  },
  describe: options => {
    return [`Sort the dice from ${options === 'desc' ? 'highest to lowest' : 'lowest to highest'}`]
  }
}
