import type { ComparisonOptions } from '../types'
import {
  formatComparisonDescription,
  formatComparisonNotation,
  parseComparisonNotation
} from '../comparison'
import { type NotationSchema, defineNotationSchema } from '../schema'

const deductFailuresPattern = /[Dd][Ff]\{((?:>=|<=|>|<|=)?\d+(?:,(?:>=|<=|>|<|=)?\d+)*)\}/

export const deductFailuresSchema: NotationSchema<ComparisonOptions> =
  defineNotationSchema<ComparisonOptions>({
    name: 'deductFailures',
    priority: 82,
    lexemeKey: 'df{..}',
    category: 'Reinterpret',

    pattern: deductFailuresPattern,

    parse: notation => {
      const match = deductFailuresPattern.exec(notation)
      if (!match?.[1]) return {}
      return { deductFailures: parseComparisonNotation(match[1]) }
    },

    toNotation: options => `df{${formatComparisonNotation(options).join(',')}}`,

    toDescription: options => [
      `Count dice showing ${formatComparisonDescription(options).join(' or ')} as -1`
    ]
  })
