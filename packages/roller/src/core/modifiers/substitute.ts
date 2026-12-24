// Reroll, Reroll Once and Unique (Sections 6.5.2, 6.5.3, 6.7.3): a die rolled
// again in its place.
import { RollError } from '../../errors'
import type { RerollOptions, UniqueOptions } from '../../notation/types'
import { type Face, REROLL_LIMIT, anyMatch } from '../roller'
import { type ModifierModule, comparison, conditionsOf } from './types'
import type { OptionText } from './types'
import { formatComparisonNotation, formatHumanList } from './words'

export const reroll: ModifierModule<'reroll'> = {
  features: ['Reroll', 'Reroll Once'],
  types: ['reroll'],
  option: () => 'reroll',
  pool: (m, pool, { draw, roller }) => {
    const replacements: { from: number; to: number }[] = []
    const rerolled = { dice: 0 }
    pool.forEach((face, i) => {
      if (!anyMatch(m.conditions, face)) return
      if (m.limit !== undefined && rerolled.dice >= m.limit) return
      rerolled.dice += 1
      const value = { face: roller.face(draw), attempts: 1 }
      while (!m.once && anyMatch(m.conditions, value.face) && value.attempts < REROLL_LIMIT) {
        value.face = roller.face(draw)
        value.attempts += 1
      }
      if (value.face !== face) replacements.push({ from: Number(face), to: Number(value.face) })
      pool[i] = value.face
    })
    return { replacements }
  },
  options: ['reroll'],
  fromOptions: (_key, value) => {
    const options = value as RerollOptions
    return [
      {
        type: 'reroll',
        conditions: conditionsOf(options),
        once: options.once === true,
        ...(options.max === undefined ? {} : { limit: options.max })
      }
    ]
  },
  toOptions: (m, current) => {
    const options: RerollOptions = comparison(m.conditions, current as RerollOptions | undefined)
    if (m.once) options.once = true
    if (m.limit !== undefined) options.max = m.limit
    return options
  }
}

export const unique: ModifierModule<'unique'> = {
  features: ['Unique'],
  types: ['unique'],
  option: () => 'unique',
  pool: (m, pool, { core, max, draw, roller }) => {
    // A pool grown past the die's distinct faces cannot be unique (Section 6.5.3).
    const faces = core.type === 'faces' ? core.faces : undefined
    const exempt =
      faces?.some(f => m.except.includes(Number(f))) ?? m.except.some(v => v >= 1 && v <= max)
    const distinct = faces === undefined ? max : new Set(faces).size
    if (!exempt && pool.length > distinct) {
      throw new RollError(
        `${pool.length} dice cannot all differ on a die of ${distinct} faces (Section 6.5.3)`
      )
    }
    const replacements: { from: number; to: number }[] = []
    pool.forEach((face, i) => {
      const taken = (value: Face): boolean =>
        !m.except.includes(Number(value)) && pool.slice(0, i).includes(value)
      if (!taken(face)) return
      const value = { face, attempts: 0 }
      while (taken(value.face) && value.attempts < REROLL_LIMIT) {
        value.face = roller.face(draw)
        value.attempts += 1
      }
      if (taken(value.face)) {
        throw new RollError('Unique found no unique value within the reroll limit (Section 6.5.3)')
      }
      replacements.push({ from: Number(face), to: Number(value.face) })
      pool[i] = value.face
    })
    return { replacements }
  },
  options: ['unique'],
  fromOptions: (_key, value) =>
    value === false
      ? []
      : [
          {
            type: 'unique',
            except: typeof value === 'object' ? [...(value as UniqueOptions).notUnique] : []
          }
        ],
  toOptions: m =>
    m.except.length === 0 ? true : ({ notUnique: [...m.except] } satisfies UniqueOptions)
}

export const rerollText: OptionText<RerollOptions> = {
  category: 'Substitute',
  notation: options => {
    const parts = formatComparisonNotation(options)
    if (!parts.length) return undefined

    if (options.once && options.max === undefined) {
      return `ro{${parts.join(',')}}`
    }

    const maxSuffix = options.max ? `${options.max}` : ''
    return `R{${parts.join(',')}}${maxSuffix}`
  },
  describe: options => {
    const { exact, greaterThan, greaterThanOrEqual, lessThan, lessThanOrEqual, max, once } = options
    const rerollList: string[] = []

    if (exact) {
      exact.forEach(roll => rerollList.push(`${roll}`))
    }

    const greaterLessList: string[] = []
    if (greaterThanOrEqual !== undefined) {
      greaterLessList.push(`greater than or equal to ${greaterThanOrEqual}`)
    }
    if (greaterThan !== undefined) {
      greaterLessList.push(`greater than ${greaterThan}`)
    }
    if (lessThanOrEqual !== undefined) {
      greaterLessList.push(`less than or equal to ${lessThanOrEqual}`)
    }
    if (lessThan !== undefined) {
      greaterLessList.push(`less than ${lessThan}`)
    }

    const exactList = formatHumanList(rerollList.map(Number))
    const greaterLess = greaterLessList.join(' or ')

    const conditions = [exactList, greaterLess].filter(Boolean).join(', ')
    if (!conditions) return []

    if (once && max === undefined) {
      return [`Reroll once ${conditions}`]
    }

    const maxText = max !== undefined ? ` (up to ${max} dice)` : ''
    return [`Reroll ${conditions}${maxText}`]
  }
}

export const uniqueText: OptionText<boolean | UniqueOptions> = {
  category: 'Substitute',
  notation: options => {
    if (options === true) return 'U'
    if (typeof options === 'object') {
      return `U{${options.notUnique.join(',')}}`
    }
    return undefined
  },
  describe: options => {
    if (options === true) return ['No Duplicate Rolls']
    if (typeof options === 'object') {
      return [`No Duplicates (except ${formatHumanList(options.notUnique)})`]
    }
    return []
  }
}
