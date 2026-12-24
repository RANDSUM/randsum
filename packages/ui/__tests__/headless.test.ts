import { describe, expect, test } from 'bun:test'
import { roll } from '@randsum/roller'
import type { DiceNotation, RollRecord } from '@randsum/roller'
import { describeGameRoll, effectText, outcomeText } from '../src/game-roll'
import { lanesText } from '../src/lanes-text'
import { CLEAR_KEY } from '../src/keys'
import { RollerState } from '../src/roller-state'

function faces(sides: number, values: readonly number[]): () => number {
  const queue = [...values]
  return () => ((queue.shift() ?? 1) - 0.5) / sides
}

function record(notation: DiceNotation, sides: number, values: readonly number[]): RollRecord {
  const [only] = roll(notation, { randomFn: faces(sides, values) }).rolls
  if (only === undefined) throw new Error('no record')
  return only
}

describe('lanesText', () => {
  test('draws a changed roll with a rule and a total row', () => {
    const text = lanesText(record('4d6L', 6, [1, 4, 3, 6]))
    expect(text).toBeDefined()
    expect(text?.lines[0]).toStartWith('4d6')
    expect(text?.lines.at(-1)).toStartWith('= 13')
    expect(text?.lines.at(-2)).toMatch(/^─+$/)
    expect(text?.key.map(k => k.notation)).toEqual(['L'])
  })

  test('an unchanged roll is just its dice', () => {
    const text = lanesText(record('3d6', 6, [2, 5, 1]))
    expect(text?.lines).toHaveLength(1)
    expect(text?.key).toEqual([])
  })

  test('gives up past maxWidth', () => {
    expect(lanesText(record('20d6', 6, []), { maxWidth: 30 })).toBeUndefined()
    expect(lanesText(record('4d6L', 6, [1, 4, 3, 6]), { maxWidth: 5 })).toBeUndefined()
  })
})

describe('game roll', () => {
  test('outcomeText turns keys and table rows into words', () => {
    expect(outcomeText('strong_hit')).toBe('Strong hit')
    expect(outcomeText({ label: 'Nailed it' })).toBe('Nailed it')
    expect(outcomeText(14)).toBeUndefined()
  })

  test('effectText signs with a real minus', () => {
    expect(effectText('hope', 1)).toBe('+1 Hope')
    expect(effectText('stress', -1)).toBe('−1 Stress')
  })

  test('prefers the headline and drops zero effects', () => {
    const view = describeGameRoll('daggerheart', {
      total: 13,
      result: 'hope',
      headline: 'Success with Hope',
      success: true,
      effects: { hope: 1, fear: 0, stress: undefined }
    })
    expect(view.title).toBe('Daggerheart')
    expect(view.said).toBe('Success with Hope')
    expect(view.success).toBe(true)
    expect(view.effects.map(e => e.text)).toEqual(['+1 Hope'])
    expect(view.records).toEqual([])
  })

  test('falls back to the outcome and the shortcode', () => {
    const view = describeGameRoll('homebrew', { total: 9, result: 'weak_hit' })
    expect(view.title).toBe('homebrew')
    expect(view.said).toBe('Weak hit')
    expect(view.effects).toEqual([])
  })
})

describe('RollerState.press', () => {
  test('a key never breaks notation that rolls', () => {
    const state = new RollerState('4d6KmK')
    state.press({ label: 'L', action: { kind: 'modifier', text: 'L' } })
    expect(state.notation).toBe('4d6LKmK')
    // Nor one that parses but cannot roll: drop the one die kept
    const advantage = new RollerState('2d20K')
    advantage.press({ label: 'H', action: { kind: 'modifier', text: 'H' } })
    expect(advantage.notation).toBe('2d20K')
    state.press(CLEAR_KEY)
    expect(state.notation).toBe('')
  })
})
