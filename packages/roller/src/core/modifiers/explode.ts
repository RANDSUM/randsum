// The explosions (Sections 6.5.5 to 6.5.9, 6.7.1, 6.7.2): a die that triggers
// rolls more dice, which join the pool or fold into the die.
import type { ComparisonOptions, ExplodeLimitOptions } from '../../notation/types'
import type { ExplosionChain } from '../../types/modifiers'
import type { Condition } from '../ast'
import { EXPLOSION_LIMIT, type Face, anyMatch, exact, extreme } from '../roller'
import { type ModifierModule, comparison } from './types'
import type { OptionText } from './types'
import { dieWord, formatComparisonNotation, listAnd, showing } from './words'

/** Compound's and Penetrate's description: a depth is a limit on each die's chain. */
function accumulate(verb: string, options: boolean | number | ComparisonOptions): string[] {
  if (options === false) return []
  const which = typeof options === 'object' ? showing(options) : ''
  const base = `${verb} dice ${which || 'showing their maximum'}`
  return typeof options === 'number' && options > 0
    ? [`${base}, at most ${options} ${options === 1 ? 'time' : 'times'} each`]
    : [base]
}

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
    const which = typeof options === 'object' ? showing(options) : ''
    return [`Explode dice ${which || 'showing their maximum'}`]
  }
}

export const explodeLimitText: OptionText<ExplodeLimitOptions> = {
  category: 'Generate',
  notation: options => {
    const parts = options.on === undefined ? [] : formatComparisonNotation(options.on)
    return parts.length === 0 ? `!${options.limit}` : `!${options.limit}{${parts.join(',')}}`
  },
  describe: options => {
    const which = options.on === undefined ? '' : showing(options.on)
    return [
      `Explode dice ${which || 'showing their maximum'}, at most ${options.limit} new ${dieWord(options.limit)}`
    ]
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
    const which = typeof options === 'object' ? showing(options) : ''
    return [`Explode each die ${which || 'showing its maximum'} once`]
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
  describe: options => accumulate('Compound', options)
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
  describe: options => accumulate('Penetrate', options)
}

export const explodeSequenceText: OptionText<number[]> = {
  category: 'Generate',
  notation: options => {
    if (!Array.isArray(options) || options.length === 0) return undefined
    return `!s{${options.join(',')}}`
  },
  describe: options => {
    if (!Array.isArray(options)) return []
    // Inflation on the largest standard die, or Reduction on the smallest, leaves no sizes (10.9.2)
    if (options.length === 0) return ['Explode dice showing their maximum through no other size']
    return [`Explode dice showing their maximum through ${listAnd(options.map(s => `d${s}`))}`]
  }
}

export const wildDieText: OptionText<boolean> = {
  category: 'Dispatch',
  notation: options => {
    if (options) return 'W'
    return undefined
  },
  describe: options => (options ? ['Make the last die wild'] : [])
}
