import { describe, expect, test } from 'bun:test'
import { roll } from '../../src/roll'
import type { RandomDie } from '../../src/types'
import { createReplayRandom } from '../../src/random'

describe('the die a draw is for', () => {
  test('roll() tells its random source each die it draws for', () => {
    const dice: (RandomDie | undefined)[] = []
    roll('1d20+2dF+1z4', {
      randomFn: die => {
        dice.push(die)
        return 0
      }
    })
    expect(dice).toEqual([
      { sides: 20 },
      { sides: 3, faces: [-1, 0, 1] },
      { sides: 3, faces: [-1, 0, 1] },
      { sides: 4, faces: [0, 1, 2, 3] }
    ])
  })

  test('a Custom Faces draw names only its size: its values count by position', () => {
    const dice: (RandomDie | undefined)[] = []
    roll('1d{-2,0,5}', {
      randomFn: die => {
        dice.push(die)
        return 0
      }
    })
    expect(dice).toEqual([{ sides: 3 }])
  })
})

describe('createReplayRandom', () => {
  test('replays values on dice of every size and kind from one queue', () => {
    const result = roll('1d20+4dF', { randomFn: createReplayRandom([17, 1, 0, -1, 1]) })
    expect(result.values).toEqual([17, 1, 0, -1, 1])
    expect(result.total).toBe(18)
  })

  test('replays explosions on the die that explodes', () => {
    const result = roll('2d6!', { randomFn: createReplayRandom([6, 2, 3]) })
    expect(result.rolls[0]?.rolls).toEqual([6, 2, 3])
  })

  test('throws when the queue runs out or a value is not a face', () => {
    expect(() => roll('2d6', { randomFn: createReplayRandom([1]) })).toThrow('exhausted')
    expect(() => roll('1d6', { randomFn: createReplayRandom([7]) })).toThrow('not a face')
    expect(() => roll('1dF', { randomFn: createReplayRandom([2]) })).toThrow('not a face')
  })
})
