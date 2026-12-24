import type { ExplodeLimitOptions } from '../types'
import {
  formatComparisonDescription,
  formatComparisonNotation,
  hasConditions,
  parseComparisonNotation
} from '../comparison'
import { type NotationSchema, defineNotationSchema } from '../schema'

const explodeLimitPattern = /!([1-9]\d*)(\{((?:>=|<=|>|<|=)?\d+(?:,(?:>=|<=|>|<|=)?\d+)*)\})?/

export const explodeLimitSchema: NotationSchema<ExplodeLimitOptions> =
  defineNotationSchema<ExplodeLimitOptions>({
    name: 'explodeLimit',
    priority: 57,
    lexemeKey: '!N',
    category: 'Generate',

    pattern: explodeLimitPattern,

    parse: notation => {
      const match = explodeLimitPattern.exec(notation)
      if (!match) return {}
      const limit = Number(match[1])
      const conditionBlock = match[3]
      const on = conditionBlock ? parseComparisonNotation(conditionBlock) : undefined
      return {
        explodeLimit: on !== undefined && hasConditions(on) ? { limit, on } : { limit }
      }
    },

    toNotation: options => {
      const parts = options.on === undefined ? [] : formatComparisonNotation(options.on)
      return parts.length === 0 ? `!${options.limit}` : `!${options.limit}{${parts.join(',')}}`
    },

    toDescription: options => {
      const conditions = options.on === undefined ? [] : formatComparisonDescription(options.on)
      const dice = options.limit === 1 ? 'die' : 'dice'
      return conditions.length === 0
        ? [`Exploding Dice, at most ${options.limit} new ${dice}`]
        : [`Exploding Dice on ${conditions.join(' or ')}, at most ${options.limit} new ${dice}`]
    }
  })
