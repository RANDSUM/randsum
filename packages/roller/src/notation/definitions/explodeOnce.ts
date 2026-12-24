import type { ComparisonOptions } from '../types'
import {
  formatComparisonDescription,
  formatComparisonNotation,
  hasConditions,
  parseComparisonNotation
} from '../comparison'
import { type NotationSchema, defineNotationSchema } from '../schema'

const explodeOncePattern = /![Oo](\{((?:>=|<=|>|<|=)?\d+(?:,(?:>=|<=|>|<|=)?\d+)*)\})?/

export const explodeOnceSchema: NotationSchema<boolean | ComparisonOptions> = defineNotationSchema<
  boolean | ComparisonOptions
>({
  name: 'explodeOnce',
  priority: 56,
  lexemeKey: '!o',
  category: 'Generate',

  pattern: explodeOncePattern,

  parse: notation => {
    const match = explodeOncePattern.exec(notation)
    if (!match) return {}
    const conditionBlock = match[2]
    if (conditionBlock) {
      const parsed = parseComparisonNotation(conditionBlock)
      if (hasConditions(parsed)) return { explodeOnce: parsed }
    }
    return { explodeOnce: true }
  },

  toNotation: options => {
    if (options === true) return '!o'
    if (typeof options === 'object') {
      const parts = formatComparisonNotation(options)
      return parts.length === 0 ? '!o' : `!o{${parts.join(',')}}`
    }
    return undefined
  },

  toDescription: options => {
    if (!options) return []
    const conditions = typeof options === 'object' ? formatComparisonDescription(options) : []
    return conditions.length === 0
      ? ['Explode each die once']
      : [`Explode each die once on ${conditions.join(' or ')}`]
  }
})
