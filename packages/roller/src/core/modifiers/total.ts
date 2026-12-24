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
    const hit = (conditions: readonly Condition[], value: number): boolean =>
      conditions.some(c => matches(c, value))
    // What each face counts (Deduct mode: a failure -1, Section 6.6.2), worked
    // out once per face value, so a large pool is one lookup a die
    const worth = new Map<number, number>()
    const countOf = (value: number): number => {
      const known = worth.get(value)
      if (known !== undefined) return known
      const counted = deduct && hit(lower, value) ? -1 : hit(m.conditions, value) ? 1 : 0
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

    return `#{${parts.join(',')}}`
  },
  describe: options => {
    // RDN Section 10.9.2: with deduct, `<=` and `<` are the failures taken off
    const { deduct, lessThan, lessThanOrEqual, ...successes } = options
    if (!deduct) {
      const which = showing(options)
      return which === '' ? [] : [`Count dice ${which}`]
    }
    const failures = showing({
      ...(lessThan === undefined ? {} : { lessThan }),
      ...(lessThanOrEqual === undefined ? {} : { lessThanOrEqual })
    })
    const counted = showing(successes)
    return [`Count dice ${counted}, less dice ${failures}`]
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
