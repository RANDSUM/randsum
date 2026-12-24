import type { KeepOptions, ModifierOptions } from '../types'
import { type NotationSchema, defineNotationSchema } from '../schema'
const keepMiddlePattern = /[Kk][Mm](\d+)?/
const keepHighestPattern = /[Kk][Hh]?(?![LlMm])(\d+)?/
const keepLowestPattern = /[Kk][Ll](\d+)?/i

export const keepSchema: NotationSchema<KeepOptions> = defineNotationSchema<KeepOptions>({
  name: 'keep',
  priority: 66,
  lexemeKey: 'K',
  category: 'Filter',

  // `KH` is Keep highest spelled out, as Foundry VTT writes it (`2d20kh1`).
  pattern: /[Kk]([LlMmHh])?([1-9]\d*)?/,

  parse: notation => {
    // Each form reads its first match, and the forms combine: `KKm` keeps the
    // highest and the middle, rather than the first form found winning.
    const result: Pick<ModifierOptions, 'drop' | 'keep'> = {}

    const middleMatch = keepMiddlePattern.exec(notation)
    if (middleMatch) {
      const count = middleMatch[1] ? Number(middleMatch[1]) : 1
      result.drop = { lowest: count, highest: count }
    }

    const keep: KeepOptions = {}
    const lowestMatch = keepLowestPattern.exec(notation)
    if (lowestMatch) keep.lowest = lowestMatch[1] ? Number(lowestMatch[1]) : 1
    const highestMatch = keepHighestPattern.exec(notation)
    if (highestMatch) keep.highest = highestMatch[1] ? Number(highestMatch[1]) : 1
    if (lowestMatch || highestMatch) result.keep = keep

    return result
  },

  toNotation: options => {
    const { highest, lowest } = options
    const parts: string[] = []

    if (highest) {
      parts.push(highest === 1 ? 'K' : `K${highest}`)
    }

    if (lowest) {
      parts.push(lowest === 1 ? 'kl' : `kl${lowest}`)
    }

    return parts.length ? parts.join('') : undefined
  },

  toDescription: options => {
    const { highest, lowest } = options
    const descriptions: string[] = []

    if (highest) {
      descriptions.push(highest > 1 ? `Keep highest ${highest}` : 'Keep highest')
    }

    if (lowest) {
      descriptions.push(lowest > 1 ? `Keep lowest ${lowest}` : 'Keep lowest')
    }

    return descriptions
  }
})
