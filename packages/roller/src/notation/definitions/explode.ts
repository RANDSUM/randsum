import type { ComparisonOptions } from '../types'
import {
  formatComparisonDescription,
  formatComparisonNotation,
  hasConditions,
  parseComparisonNotation
} from '../comparison'
import { type NotationSchema, defineNotationSchema } from '../schema'

// A bare `!` is whatever is left once the longer forms have had their turn
// (RDN P3): `!!`, `!p`, `!s{`, `!i` and `!r` are never Explode, while `!!!` is
// Compound then Explode and `!sa` is Explode then Sort.
const explodePattern =
  /!(?!!|[pPiIoO]|\d|[sS]\{|[rR](?![oO]?\{))(\{((?:>=|<=|>|<|=)?\d+(?:,(?:>=|<=|>|<|=)?\d+)*)\})?/

// `parse` may be handed a whole notation string, where a `!` beside another `!`
// belongs to Compound.
const explodeParsePattern = new RegExp(`(?<!!)${explodePattern.source}`)

export const explodeSchema: NotationSchema<boolean | ComparisonOptions> = defineNotationSchema<
  boolean | ComparisonOptions
>({
  name: 'explode',
  priority: 50,
  lexemeKey: '!',
  category: 'Generate',

  pattern: explodePattern,

  parse: notation => {
    const match = explodeParsePattern.exec(notation)
    if (!match) return {}

    const conditionBlock = match[2]
    if (conditionBlock) {
      const parsed = parseComparisonNotation(conditionBlock)
      if (hasConditions(parsed)) {
        return { explode: parsed }
      }
    }

    return { explode: true }
  },

  toNotation: options => {
    if (options === true) return '!'
    if (typeof options === 'object') {
      const parts = formatComparisonNotation(options)
      if (!parts.length) return '!'
      return `!{${parts.join(',')}}`
    }
    return undefined
  },

  toDescription: options => {
    if (!options) return []
    if (options === true) return ['Exploding Dice']
    if (typeof options === 'object') {
      const conditions = formatComparisonDescription(options)
      if (conditions.length === 0) return ['Exploding Dice']
      return [`Exploding Dice on ${conditions.join(' or ')}`]
    }
    return ['Exploding Dice']
  }
})
