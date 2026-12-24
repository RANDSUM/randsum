import type { ComparisonOptions } from '../types'
import {
  formatComparisonDescription,
  formatComparisonNotation,
  parseComparisonNotation
} from '../comparison'
import { type NotationSchema, defineNotationSchema } from '../schema'

const subtractFailuresPattern = /[Ss][Ff]\{((?:>=|<=|>|<|=)?\d+(?:,(?:>=|<=|>|<|=)?\d+)*)\}/

export const subtractFailuresSchema: NotationSchema<ComparisonOptions> =
  defineNotationSchema<ComparisonOptions>({
    name: 'subtractFailures',
    priority: 81,
    lexemeKey: 'sf{..}',
    category: 'Reinterpret',

    pattern: subtractFailuresPattern,

    parse: notation => {
      const match = subtractFailuresPattern.exec(notation)
      if (!match?.[1]) return {}
      return { subtractFailures: parseComparisonNotation(match[1]) }
    },

    toNotation: options => `sf{${formatComparisonNotation(options).join(',')}}`,

    toDescription: options => [
      `Subtract dice showing ${formatComparisonDescription(options).join(' or ')} from the total`
    ]
  })
