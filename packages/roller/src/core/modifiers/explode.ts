// The explosions (Sections 6.5.5 to 6.5.9, 6.7.1, 6.7.2): a die that triggers
// rolls more dice, which join the pool or fold into the die.
import type { ComparisonOptions, ExplodeLimitOptions } from '../../notation/types'
import type { ExplosionChain } from '../../types/modifiers'
import type { Condition } from '../ast'
import { EXPLOSION_LIMIT, type Face, anyMatch, exact, extreme } from '../roller'
import { type ModifierModule, comparison, conditionsOf } from './types'
import type { OptionText } from './types'
import { formatComparisonDescription, formatComparisonNotation } from './words'

const INFLATION_SIZES: readonly number[] = [4, 6, 8, 10, 12, 20, 100]

function trigger(
  conditions: readonly Condition[] | undefined,
  max: number
): (value: Face) => boolean {
  return value => (conditions === undefined ? value === max : anyMatch(conditions, value))
}

const on = (conditions: readonly Condition[] | undefined): true | ComparisonOptions =>
  conditions === undefined ? true : comparison(conditions)

export const explode: ModifierModule<'explode' | 'explodeLimit'> = {
  features: ['Explode', 'Explode Limit'],
  types: ['explode', 'explodeLimit'],
  option: m => (m.type === 'explodeLimit' ? 'explodeLimit' : 'explode'),
  pool: (m, pool, { draw, max, roller }) => {
    const triggers = trigger(m.conditions, max)
    const budget = { left: m.type === 'explodeLimit' ? m.limit : Number.POSITIVE_INFINITY }
    const explosions: ExplosionChain[] = []
    for (const i of Array.from({ length: pool.length }, (_, k) => k)) {
      const from = pool[i] ?? 0
      const rolls: number[] = []
      const chain = { value: from }
      while (triggers(chain.value) && rolls.length < EXPLOSION_LIMIT && budget.left > 0) {
        chain.value = roller.face(draw)
        rolls.push(Number(chain.value))
        budget.left -= 1
      }
      if (rolls.length > 0) explosions.push({ from: Number(from), rolls })
    }
    for (const e of explosions) pool.push(...e.rolls)
    return { explosions }
  },
  options: ['explode', 'explodeLimit'],
  fromOptions: (key, value) => {
    if (value === false) return []
    if (key === 'explodeLimit') {
      const { limit, on: when } = value as ExplodeLimitOptions
      return [
        {
          type: 'explodeLimit',
          limit,
          ...(typeof when === 'object' ? { conditions: conditionsOf(when) } : {})
        }
      ]
    }
    return [
      typeof value === 'object'
        ? { type: 'explode', conditions: conditionsOf(value as ComparisonOptions) }
        : { type: 'explode' }
    ]
  },
  toOptions: m =>
    m.type === 'explodeLimit'
      ? ({
          limit: m.limit,
          ...(m.conditions === undefined ? {} : { on: comparison(m.conditions) })
        } satisfies ExplodeLimitOptions)
      : on(m.conditions)
}

export const explodeOnce: ModifierModule<'explodeOnce'> = {
  features: ['Explode Once'],
  types: ['explodeOnce'],
  option: () => 'explodeOnce',
  pool: (m, pool, { draw, max, roller }) => {
    const triggers = trigger(m.conditions, max)
    const explosions: ExplosionChain[] = pool
      .filter(triggers)
      .map(from => ({ from: Number(from), rolls: [Number(roller.face(draw))] }))
    for (const e of explosions) pool.push(...e.rolls)
    return { explosions }
  },
  options: ['explodeOnce'],
  fromOptions: (_key, value) =>
    value === false
      ? []
      : [
          typeof value === 'object'
            ? { type: 'explodeOnce', conditions: conditionsOf(value as ComparisonOptions) }
            : { type: 'explodeOnce' }
        ],
  toOptions: m => on(m.conditions)
}

export const compound: ModifierModule<'compound' | 'penetrate'> = {
  features: ['Compound', 'Penetrate'],
  types: ['compound', 'penetrate'],
  option: m => m.type,
  pool: (m, pool, { draw, max, roller }) => {
    const triggers = trigger(m.conditions, max)
    const limit = m.depth > 0 ? Math.min(m.depth, EXPLOSION_LIMIT) : EXPLOSION_LIMIT
    const explosions: ExplosionChain[] = []
    pool.forEach((face, i) => {
      if (!triggers(face)) return
      const rolls: number[] = []
      const state = { total: Number(face) }
      for (;;) {
        const added = roller.number(draw)
        rolls.push(added)
        state.total = exact(state.total + (m.type === 'penetrate' ? added - 1 : added), 'A die')
        if (!triggers(added) || rolls.length >= limit) break
      }
      explosions.push({ from: Number(face), rolls, to: state.total })
      pool[i] = state.total
    })
    return { explosions }
  },
  // A depth written as 0 stays 0: until the safety limit, as no depth is.
  options: ['compound', 'penetrate'],
  fromOptions: (key, value) => {
    const type = key === 'penetrate' ? 'penetrate' : 'compound'
    if (value === false) return []
    if (typeof value === 'number') return [{ type, depth: value }]
    return [
      typeof value === 'object'
        ? { type, depth: 0, conditions: conditionsOf(value as ComparisonOptions) }
        : { type, depth: 0 }
    ]
  },
  toOptions: m =>
    m.conditions !== undefined ? comparison(m.conditions) : /\d$/.test(m.text) ? m.depth : true
}

/** The sizes a sequence explodes through: as written, or Inflation's and Reduction's (6.7.1, 6.7.2). */
export function sequenceSizes(
  sizes: readonly number[] | 'inflation' | 'reduction',
  sides: number
): readonly number[] {
  if (sizes === 'inflation') return INFLATION_SIZES.filter(s => s > sides)
  if (sizes === 'reduction') return INFLATION_SIZES.filter(s => s < sides).reverse()
  return sizes
}

export const explodeSequence: ModifierModule<'explodeSequence'> = {
  features: ['Explode Sequence', 'Inflation', 'Reduction'],
  types: ['explodeSequence'],
  option: () => 'explodeSequence',
  pool: (m, pool, { core, max, roller }) => {
    const sizes = sequenceSizes(m.sizes, core.type === 'faces' ? 0 : core.sides)
    if (sizes.length === 0) return undefined
    const explosions: ExplosionChain[] = []
    for (const from of pool) {
      if (from !== max) continue
      const rolls: number[] = []
      for (const step of Array.from({ length: sizes.length + EXPLOSION_LIMIT }, (_, k) => k)) {
        const size = sizes[Math.min(step, sizes.length - 1)] ?? 1
        const value = roller.number({ sides: size })
        rolls.push(value)
        if (value !== size) break
      }
      explosions.push({ from: Number(from), rolls })
    }
    for (const e of explosions) pool.push(...e.rolls)
    return { explosions }
  },
  options: ['explodeSequence'],
  fromOptions: (_key, value) =>
    (value as number[]).length === 0
      ? []
      : [{ type: 'explodeSequence', sizes: [...(value as number[])] }],
  toOptions: (m, _current, core) => [
    ...sequenceSizes(m.sizes, core.type === 'faces' ? 0 : core.sides)
  ]
}

export const wild: ModifierModule<'wild'> = {
  features: ['Wild Die'],
  types: ['wild'],
  option: () => 'wildDie',
  pool: (_m, pool, { draw, max, roller }) => {
    const last = pool.length - 1
    const value = pool[last]
    if (value === max) {
      const rolls: number[] = []
      const state = { total: max }
      for (;;) {
        const added = roller.number(draw)
        rolls.push(added)
        state.total = exact(state.total + added, 'A die')
        if (added !== max || rolls.length >= EXPLOSION_LIMIT) break
      }
      pool[last] = state.total
      return { explosions: [{ from: max, rolls, to: state.total }] }
    }
    if (value === 1) {
      pool.splice(last, 1)
      if (pool.length > 0) pool.splice(extreme(pool, 'highest'), 1)
    }
    return undefined
  },
  options: ['wildDie'],
  fromOptions: (_key, value) => (value === true ? [{ type: 'wild' }] : []),
  toOptions: () => true
}

export const explodeText: OptionText<boolean | ComparisonOptions> = {
  category: 'Generate',
  notation: options => {
    if (options === true) return '!'
    if (typeof options === 'object') {
      const parts = formatComparisonNotation(options)
      if (!parts.length) return '!'
      return `!{${parts.join(',')}}`
    }
    return undefined
  },
  describe: options => {
    if (!options) return []
    if (options === true) return ['Exploding Dice']
    if (typeof options === 'object') {
      const conditions = formatComparisonDescription(options)
      if (conditions.length === 0) return ['Exploding Dice']
      return [`Exploding Dice on ${conditions.join(' or ')}`]
    }
    return ['Exploding Dice']
  }
}

export const explodeLimitText: OptionText<ExplodeLimitOptions> = {
  category: 'Generate',
  notation: options => {
    const parts = options.on === undefined ? [] : formatComparisonNotation(options.on)
    return parts.length === 0 ? `!${options.limit}` : `!${options.limit}{${parts.join(',')}}`
  },
  describe: options => {
    const conditions = options.on === undefined ? [] : formatComparisonDescription(options.on)
    const dice = options.limit === 1 ? 'die' : 'dice'
    return conditions.length === 0
      ? [`Exploding Dice, at most ${options.limit} new ${dice}`]
      : [`Exploding Dice on ${conditions.join(' or ')}, at most ${options.limit} new ${dice}`]
  }
}

export const explodeOnceText: OptionText<boolean | ComparisonOptions> = {
  category: 'Generate',
  notation: options => {
    if (options === true) return '!o'
    if (typeof options === 'object') {
      const parts = formatComparisonNotation(options)
      return parts.length === 0 ? '!o' : `!o{${parts.join(',')}}`
    }
    return undefined
  },
  describe: options => {
    if (!options) return []
    const conditions = typeof options === 'object' ? formatComparisonDescription(options) : []
    return conditions.length === 0
      ? ['Explode each die once']
      : [`Explode each die once on ${conditions.join(' or ')}`]
  }
}

export const compoundText: OptionText<boolean | number | ComparisonOptions> = {
  category: 'Accumulate',
  notation: options => {
    if (options === true) return '!!'
    if (typeof options === 'number') return `!!${options}`
    if (typeof options === 'object') {
      const parts = formatComparisonNotation(options)
      if (!parts.length) return '!!'
      return `!!{${parts.join(',')}}`
    }
    return undefined
  },
  describe: options => {
    if (options === true) return ['Compounding Dice']
    if (options === 0) return ['Compounding Dice (unlimited)']
    if (typeof options === 'number') return [`Compounding Dice (max ${options} times)`]
    if (typeof options === 'object') {
      const conditions = formatComparisonDescription(options)
      if (conditions.length === 0) return ['Compounding Dice']
      return [`Compounding Dice on ${conditions.join(' or ')}`]
    }
    return []
  }
}

export const penetrateText: OptionText<boolean | number | ComparisonOptions> = {
  category: 'Accumulate',
  notation: options => {
    if (options === true) return '!p'
    if (typeof options === 'number') return `!p${options}`
    if (typeof options === 'object') {
      const parts = formatComparisonNotation(options)
      if (!parts.length) return '!p'
      return `!p{${parts.join(',')}}`
    }
    return undefined
  },
  describe: options => {
    if (options === true) return ['Penetrating Dice']
    if (options === 0) return ['Penetrating Dice (unlimited)']
    if (typeof options === 'number') return [`Penetrating Dice (max ${options} times)`]
    if (typeof options === 'object') {
      const conditions = formatComparisonDescription(options)
      if (conditions.length === 0) return ['Penetrating Dice']
      return [`Penetrating Dice on ${conditions.join(' or ')}`]
    }
    return []
  }
}

export const explodeSequenceText: OptionText<number[]> = {
  category: 'Generate',
  notation: options => {
    if (!Array.isArray(options) || options.length === 0) return undefined
    return `!s{${options.join(',')}}`
  },
  describe: options => {
    if (!Array.isArray(options) || options.length === 0) return []
    const parts = options.map(s => `d${s}`)
    return [`Explode through sequence: ${parts.join(', ')}`]
  }
}

export const wildDieText: OptionText<boolean> = {
  category: 'Dispatch',
  notation: options => {
    if (options) return 'W'
    return undefined
  },
  describe: options => {
    if (options) return ['Wild Die (compound on max, penalty on 1)']
    return []
  }
}
