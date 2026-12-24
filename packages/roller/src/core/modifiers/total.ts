// The total phase (Section 6.6): Count, the failure counts, the margins and Sort.
import type { ComparisonOptions, CountOptions } from '../../notation/types'
import { anyMatch, matches } from '../roller'
import { type ModifierModule, comparison, conditionsOf } from './types'

export const count: ModifierModule<'count'> = {
  features: ['Count', 'Count Successes', 'Count Failures'],
  types: ['count'],
  option: () => 'count',
  total: (m, pool) => {
    const numbers = pool.map(Number)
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
  },
  options: ['count'],
  fromOptions: (_key, value) => [
    { type: 'count', conditions: conditionsOf(value as CountOptions) }
  ],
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
  options: ['subtractFailures', 'deductFailures'],
  fromOptions: (key, value) => [
    {
      type: key === 'deductFailures' ? 'deductFailures' : 'subtractFailures',
      conditions: conditionsOf(value as ComparisonOptions)
    }
  ],
  toOptions: (m, current) => comparison(m.conditions, current as ComparisonOptions | undefined)
}

export const margin: ModifierModule<'margin' | 'marginBelow'> = {
  features: ['Margin of Success', 'Margin Below'],
  types: ['margin', 'marginBelow'],
  // Margin of Success is the options object's minus.
  option: m => (m.type === 'margin' ? 'minus' : 'marginBelow'),
  total: (m, _pool, total) => (m.type === 'margin' ? total - m.target : m.target - total),
  // Margins written twice add up (Section 6.9).
  options: ['marginBelow'],
  fromOptions: (_key, value) => [{ type: 'marginBelow', target: value as number }],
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
  options: ['sort'],
  fromOptions: (_key, value) => [
    { type: 'sort', order: value === 'desc' ? 'descending' : 'ascending' }
  ],
  toOptions: m => (m.order === 'ascending' ? 'asc' : 'desc')
}
