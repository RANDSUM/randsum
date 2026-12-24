// Drop, Keep and Keep Middle (Sections 6.5.1, 6.5.4, 6.7.5): dice removed.
import type { DropOptions, KeepOptions } from '../../notation/types'
import { anyMatch, removeExtremes } from '../roller'
import { type ModifierModule, comparison, conditionsOf } from './types'
import type { OptionText } from './types'
import { formatHumanList } from './words'

export const drop: ModifierModule<'drop' | 'dropWhere'> = {
  features: ['Drop'],
  types: ['drop', 'dropWhere'],
  option: () => 'drop',
  pool: (m, pool) => {
    if (m.type === 'drop') {
      removeExtremes(pool, m.end, m.count)
      return undefined
    }
    const kept = pool.filter(face => !anyMatch(m.conditions, face))
    pool.length = 0
    pool.push(...kept)
    return undefined
  },
  options: ['drop'],
  // A conditional Drop runs before L and H (Section 6.5.4).
  fromOptions: (_key, value) => {
    const options = value as DropOptions
    const conditions = conditionsOf(options)
    return [
      ...(conditions.length > 0 ? [{ type: 'dropWhere' as const, conditions }] : []),
      ...(options.lowest
        ? [{ type: 'drop' as const, end: 'lowest' as const, count: options.lowest }]
        : []),
      ...(options.highest
        ? [{ type: 'drop' as const, end: 'highest' as const, count: options.highest }]
        : [])
    ]
  },
  toOptions: (m, current) => {
    const options: DropOptions = { ...(current as DropOptions | undefined) }
    if (m.type === 'dropWhere') return comparison(m.conditions, options)
    options[m.end] = (options[m.end] ?? 0) + m.count
    return options
  }
}

export const keep: ModifierModule<'keep' | 'keepMiddle'> = {
  features: ['Keep', 'Keep Middle'],
  types: ['keep', 'keepMiddle'],
  option: m => (m.type === 'keepMiddle' ? 'drop' : 'keep'),
  pool: (m, pool) => {
    if (m.type === 'keep') {
      removeExtremes(pool, m.end === 'highest' ? 'lowest' : 'highest', pool.length - m.count)
      return undefined
    }
    removeExtremes(pool, 'lowest', m.count)
    removeExtremes(pool, 'highest', m.count)
    return undefined
  },
  // Keep Middle is the options object's drop of both ends.
  options: ['keep'],
  fromOptions: (_key, value) => {
    const options = value as KeepOptions
    return [
      ...(options.highest === undefined
        ? []
        : [{ type: 'keep' as const, end: 'highest' as const, count: options.highest }]),
      ...(options.lowest === undefined
        ? []
        : [{ type: 'keep' as const, end: 'lowest' as const, count: options.lowest }])
    ]
  },
  toOptions: (m, current) => {
    if (m.type === 'keepMiddle') {
      const drop: DropOptions = { ...(current as DropOptions | undefined) }
      return {
        ...drop,
        lowest: (drop.lowest ?? 0) + m.count,
        highest: (drop.highest ?? 0) + m.count
      }
    }
    const keep: KeepOptions = { ...(current as KeepOptions | undefined) }
    keep[m.end] = (keep[m.end] ?? 0) + m.count
    return keep
  }
}

export const dropText: OptionText<DropOptions> = {
  category: 'Filter',
  notation: options => {
    const { highest, lowest, greaterThan, greaterThanOrEqual, lessThan, lessThanOrEqual, exact } =
      options
    const parts: string[] = []

    const dropList: string[] = []

    if (greaterThanOrEqual !== undefined) dropList.push(`>=${greaterThanOrEqual}`)
    if (greaterThan !== undefined) dropList.push(`>${greaterThan}`)
    if (lessThanOrEqual !== undefined) dropList.push(`<=${lessThanOrEqual}`)
    if (lessThan !== undefined) dropList.push(`<${lessThan}`)
    if (exact) exact.forEach(roll => dropList.push(`${roll}`))

    // In the order Drop applies them: conditions, then lowest, then highest
    if (dropList.length > 0) {
      parts.push(`D{${dropList.join(',')}}`)
    }

    if (lowest) {
      parts.push(lowest === 1 ? 'L' : `L${lowest}`)
    }

    if (highest) {
      parts.push(highest === 1 ? 'H' : `H${highest}`)
    }

    return parts.length ? parts.join('') : undefined
  },
  describe: options => {
    const { highest, lowest, greaterThan, greaterThanOrEqual, lessThan, lessThanOrEqual, exact } =
      options
    // In the order Drop applies them: conditions, then lowest, then highest
    const descriptions: string[] = []

    if (exact) {
      descriptions.push(`Drop ${formatHumanList(exact)}`)
    }

    if (greaterThanOrEqual !== undefined) {
      descriptions.push(`Drop greater than or equal to ${greaterThanOrEqual}`)
    }

    if (greaterThan !== undefined) {
      descriptions.push(`Drop greater than ${greaterThan}`)
    }

    if (lessThanOrEqual !== undefined) {
      descriptions.push(`Drop less than or equal to ${lessThanOrEqual}`)
    }

    if (lessThan !== undefined) {
      descriptions.push(`Drop less than ${lessThan}`)
    }

    if (lowest) {
      descriptions.push(lowest > 1 ? `Drop lowest ${lowest}` : 'Drop lowest')
    }

    if (highest) {
      descriptions.push(highest > 1 ? `Drop highest ${highest}` : 'Drop highest')
    }

    return descriptions
  }
}

export const keepText: OptionText<KeepOptions> = {
  category: 'Filter',
  notation: options => {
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
  describe: options => {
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
}
