// Cap and Replace (Sections 6.4.1, 6.4.2): each die swapped one for one.
import type { ComparisonOptions, ReplaceOptions } from '../../notation/types'
import { parseComparisonNotation } from '../../notation/comparison'
import { type Face, anyMatch } from '../roller'
import { type ModifierModule, comparison, conditionsOf } from './types'

function swaps(before: readonly Face[], after: readonly Face[]): { from: number; to: number }[] {
  return before.flatMap((from, i) => {
    const to = after[i]
    return to !== undefined && to !== from ? [{ from: Number(from), to: Number(to) }] : []
  })
}

export const cap: ModifierModule<'cap'> = {
  features: ['Cap'],
  types: ['cap'],
  option: () => 'cap',
  pool: (m, pool) => {
    const before = [...pool]
    const upper = m.conditions.filter(c => c.op !== '<' && c.op !== '<=')
    const lower = m.conditions.filter(c => c.op === '<' || c.op === '<=')
    pool.forEach((face, i) => {
      const value = Number(face)
      const capped = upper.reduce((v, c) => Math.min(v, c.value), value)
      pool[i] = lower.reduce((v, c) => Math.max(v, c.value), capped)
    })
    return { replacements: swaps(before, pool) }
  },
  // A bare integer is a ceiling, which the options object holds as `exact`.
  options: ['cap'],
  fromOptions: (_key, value) => [
    { type: 'cap', conditions: conditionsOf(value as ComparisonOptions) }
  ],
  toOptions: (m, current) => {
    const braces = /\{(.*)\}/.exec(m.text)?.[1]
    const written: ComparisonOptions =
      braces === undefined ? comparison(m.conditions) : parseComparisonNotation(braces)
    return { ...(current as ComparisonOptions | undefined), ...written }
  }
}

export const replace: ModifierModule<'replace'> = {
  features: ['Replace'],
  types: ['replace'],
  option: () => 'replace',
  pool: (m, pool) => {
    const replacements: { from: number; to: number }[] = []
    for (const rule of m.rules) {
      pool.forEach((face, i) => {
        if (anyMatch([rule.from], face) && face !== rule.to) {
          replacements.push({ from: Number(face), to: rule.to })
          pool[i] = rule.to
        }
      })
    }
    return { replacements }
  },
  options: ['replace'],
  fromOptions: (_key, value) => [
    {
      type: 'replace',
      rules: (Array.isArray(value) ? value : [value]).flatMap((rule: ReplaceOptions) =>
        (typeof rule.from === 'number'
          ? [{ op: '=' as const, value: rule.from }]
          : conditionsOf(rule.from)
        ).map(from => ({ from, to: rule.to }))
      )
    }
  ],
  toOptions: (m, current) => {
    const rules: ReplaceOptions[] = m.rules.map(rule => ({
      from: rule.from.op === '=' ? rule.from.value : comparison([rule.from]),
      to: rule.to
    }))
    return [...((current as ReplaceOptions[] | undefined) ?? []), ...rules]
  }
}
