import { afterEach, describe, expect, test } from 'bun:test'
import type { DiceNotation, RollerRollResult } from '@randsum/roller'
import { createSeededRandom } from '@randsum/roller/random'
import { roll } from '@randsum/roller/roll'
import { notation as toNotation } from '@randsum/roller/validate'
import { lanesOr, renderLanes, renderWorkings } from '../src/lanes'

const realRandom = Math.random

/** Makes the next d6 rolls come up as `faces`, in order. */
function rigD6(faces: readonly number[]): void {
  const queue = [...faces]
  Math.random = () => ((queue.shift() ?? 1) - 0.5) / 6
}

function lanesFor(notation: string, faces: readonly number[]): string {
  rigD6(faces)
  const record = roll(toNotation(notation)).rolls[0]
  if (record === undefined) throw new Error('no pool')
  return (renderLanes(record) ?? []).join('\n')
}

afterEach(() => {
  Math.random = realRandom
})

describe('renderLanes', () => {
  test('an explosion joins its dice with a plain arrow in the next lane', () => {
    expect(lanesFor('2d6!', [6, 3, 2])).toBe(
      [
        '```',
        '2d6   6     3',
        '!     6→ 2  │',
        '─────────────',
        '= 11  6  2  3',
        '```',
        '-# `!` Explode dice showing their maximum'
      ].join('\n')
    )
  })

  test('a removed die runs a dashed line down to the step that takes it', () => {
    const text = lanesFor('3d6R{1}L', [1, 2, 5, 4])
    expect(text).toContain('3d6   1  2  5\nR{1}  4  ╎  │\nL     │  2  │\n')
    expect(text).toContain('= 9   4     5')
    expect(text).toContain('-# `R{1}` Reroll dice showing 1  ·  `L` Drop the lowest die')
  })

  test('an unchanged roll is just its dice, with no Result row or key', () => {
    expect(lanesFor('2d6', [4, 1])).toBe('```\n2d6  4  1\n```')
  })

  test('a grid wider than a phone gets no lanes', () => {
    rigD6(Array.from({ length: 30 }, () => 3))
    const record = roll(toNotation('30d6')).rolls[0]
    expect(record).toBeDefined()
    expect(record === undefined ? undefined : renderLanes(record)).toBeUndefined()
  })

  test('a game roll gets lanes only when a step changed its dice', () => {
    rigD6([2, 5, 4])
    const kept = roll(toNotation('3d6L')).rolls
    expect(lanesOr({ rolls: kept }, ['fallback']).join('\n')).toContain(
      '-# `L` Drop the lowest die'
    )
    rigD6([2, 5])
    const plain = roll(toNotation('2d6')).rolls
    expect(lanesOr({ rolls: plain }, ['fallback'])).toEqual(['fallback'])
    expect(lanesOr({ rolls: [...kept, ...plain] }, ['fallback'])).toEqual(['fallback'])
  })
})

describe('renderWorkings', () => {
  const rolled = (notation: string): RollerRollResult =>
    roll(notation as DiceNotation, { randomFn: createSeededRandom(7) })

  test('a plain sum needs none', () => {
    expect(renderWorkings(rolled('4d6L+3'))).toEqual([])
  })

  test('parentheses get a code block of their rows', () => {
    const block = renderWorkings(rolled('(1d8+4)*2'))
    expect(block[0]).toBe('```')
    expect(block.at(-1)).toBe('```')
    expect(block).toHaveLength(4)
  })

  test('a backtick typed in an annotation cannot close the block', () => {
    const block = renderWorkings(rolled('(1d8+4[a```b])*2'))
    expect(block.slice(1, -1).join('')).not.toContain('`')
  })

  test('a block past its length is left out rather than cut', () => {
    expect(renderWorkings(rolled('(1d8+4)*2'), { maxLength: 10 })).toEqual([])
  })
})
