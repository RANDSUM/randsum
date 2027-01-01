// What every modifier and the evaluator share: the dice source, the counted
// draws and the helpers that read conditions (Sections 5, 9.4, 11.3).
import { RollError } from '../errors'
import type { Condition, DieCore } from './ast'

/** The die a dice source is asked to roll. */
export interface DieDraw {
  readonly sides: number
  /** A Custom Faces die's faces (Fate, Zero-Bias and Coin dice say which with `alias`). */
  readonly faces?: readonly (number | string)[]
  readonly alias?: 'fate' | 'zero-bias' | 'coin'
}

/** Answers which face a die shows: a position from 1 to `die.sides`. */
export type DiceSource = (die: DieDraw) => number

/** The reference bound on die rolls per notation (Section 9.4). */
export const MAX_DRAWS = 1_000_000
/** Explosions, compounds and Wild Die per die; a geometric die's sequence (Sections 9.1, 9.2). */
export const EXPLOSION_LIMIT = 1000
/** Reroll and Unique attempts per die (Section 9.3). */
export const REROLL_LIMIT = 99

export type Face = number | string

export function exact(value: number, what: string): number {
  if (!Number.isSafeInteger(value)) {
    throw new RollError(`${what} is not an exact integer (Section 9.4)`)
  }
  return value
}

export function matches(condition: Condition, value: number): boolean {
  switch (condition.op) {
    case '>':
      return value > condition.value
    case '>=':
      return value >= condition.value
    case '<':
      return value < condition.value
    case '<=':
      return value <= condition.value
    default:
      return value === condition.value
  }
}

export const anyMatch = (conditions: readonly Condition[], value: Face): boolean =>
  typeof value === 'number' && conditions.some(c => matches(c, value))

/** Index of the lowest (or highest) value, the earliest on a tie (Section 6.5.1). */
export function extreme(pool: readonly Face[], end: 'lowest' | 'highest'): number {
  const state = { index: -1, value: 0 }
  pool.forEach((face, i) => {
    const value = Number(face)
    const better = end === 'lowest' ? value < state.value : value > state.value
    if (state.index === -1 || better) {
      state.index = i
      state.value = value
    }
  })
  return state.index
}

/**
 * Removes `count` dice from one end, each the earliest on a tie, as `extreme`
 * picks them one at a time: one stable sort of positions, not a scan per die.
 */
/** Removes the `count` lowest or highest dice; a count below 0 removes none (Sections 6.5.4, 6.7.1). */
export function removeExtremes(pool: Face[], end: 'lowest' | 'highest', count: number): void {
  const sign = end === 'lowest' ? 1 : -1
  const gone = new Set(
    pool
      .map((face, index) => ({ value: Number(face), index }))
      .sort((a, b) => sign * (a.value - b.value) || a.index - b.index)
      .slice(0, Math.max(0, Math.min(count, pool.length)))
      .map(entry => entry.index)
  )
  const kept = pool.filter((_, index) => !gone.has(index))
  // Written back by index: spreading a large pool into splice overflows the stack
  kept.forEach((face, index) => {
    pool[index] = face
  })
  pool.length = kept.length
}

export function drawOf(core: DieCore): DieDraw {
  if (core.type === 'faces') {
    return {
      sides: core.faces.length,
      faces: core.faces,
      ...(core.alias === undefined ? {} : { alias: core.alias })
    }
  }
  return { sides: core.sides }
}

/** The highest face, which the unconditioned explosions trigger on (Section 4.6). */
export function maxOf(core: DieCore): number {
  if (core.type !== 'faces') return core.sides
  return core.faces.reduce<number>(
    (max, face) => Math.max(max, Number(face)),
    Number.NEGATIVE_INFINITY
  )
}

/** Asks the dice source for faces, counting every draw against the bound of Section 9.4. */
export class Roller {
  private draws = 0

  constructor(private readonly source: DiceSource) {}

  /** One face of a die. */
  face(die: DieDraw): Face {
    this.draws += 1
    if (this.draws > MAX_DRAWS) {
      throw new RollError(`The roll draws more than ${MAX_DRAWS} dice (Section 9.4)`)
    }
    const position = this.source(die)
    if (!Number.isInteger(position) || position < 1 || position > die.sides) {
      throw new RollError(`The dice source answered ${position} for a die of ${die.sides} sides`)
    }
    return die.faces === undefined ? position : (die.faces[position - 1] ?? position)
  }

  number(die: DieDraw): number {
    return Number(this.face(die))
  }

  /**
   * The first `count` values of a shuffled pass of 1..sides, for draw dice
   * (Section 4.4): Fisher-Yates, run only as far as the values drawn, so a pass
   * costs one draw per die however many sides it has.
   */
  pass(sides: number, count: number): number[] {
    const swapped = new Map<number, number>()
    const at = (i: number): number => swapped.get(i) ?? i + 1
    return Array.from({ length: Math.min(count, sides) }, (_, i) => {
      const j = i + this.number({ sides: sides - i }) - 1
      const value = at(j)
      swapped.set(j, at(i))
      return value
    })
  }
}
