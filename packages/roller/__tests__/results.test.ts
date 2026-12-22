import { describe, expect, test } from 'bun:test'
import { roll } from '../src/roll'
import { createSeededRandom } from '../src/random'
import { notation as toNotation } from '../src/validate'
import { diceMaximum, exceedsLimits, removedDice, wordFaces } from '../src/results'
import { STRESS_ITERATIONS } from './stressIterations'

describe('removedDice', () => {
  test('a drop removes the lowest die, and the kept dice are the rest', () => {
    Array.from({ length: STRESS_ITERATIONS }).forEach(() => {
      const [pool] = roll('4d6L').rolls
      if (pool === undefined) throw new Error('no pool')
      const removed = removedDice(pool)
      expect(removed).toHaveLength(1)
      expect(removed[0]).toBe(Math.min(...pool.initialRolls))
      expect([...pool.rolls, ...removed].sort()).toEqual([...pool.initialRolls].sort())
    })
  })

  test('a plain roll removes nothing', () => {
    const [pool] = roll('3d8').rolls
    expect(pool && removedDice(pool)).toEqual([])
  })
})

describe('diceMaximum', () => {
  test('sums each pool at its highest face, leaving flat numbers out', () => {
    expect(diceMaximum(roll('2d8+3'))).toBe(16)
    expect(diceMaximum(roll('2d8', '1d6'))).toBe(22)
  })

  test('a subtracted pool takes away its fewest', () => {
    expect(diceMaximum(roll('1d20-1d4'))).toBe(19)
  })

  test('reads custom numeric faces', () => {
    expect(diceMaximum(roll('4dF'))).toBe(4)
  })

  test('takes records as well as a result', () => {
    const r = roll('3d6', { randomFn: createSeededRandom(1) })
    expect(diceMaximum(r.rolls)).toBe(18)
  })
})

describe('exceedsLimits', () => {
  const limits = { maxDice: 100, maxSides: 1000, maxLength: 40 }

  test('passes notation within the limits', () => {
    expect(exceedsLimits('4d6L+2', limits)).toBeUndefined()
    expect(exceedsLimits('100d1000', limits)).toBeUndefined()
  })

  test('names the limit a notation is over', () => {
    expect(exceedsLimits('500d6', limits)).toBe('At most 100 dice in a pool.')
    expect(exceedsLimits('1d20+2d5000', limits)).toBe('At most 1000 sides on a die.')
    expect(exceedsLimits(`1d6${'+1'.repeat(30)}`, limits)).toBe('Keep it under 40 characters.')
  })

  test('leaves notation that does not parse to validateNotation', () => {
    expect(exceedsLimits('not dice', limits)).toBeUndefined()
  })
})

describe('wordFaces', () => {
  test('names the faces of the dice that count', () => {
    const [pool] = roll(toNotation('4d{fire,ice}L')).rolls
    if (pool === undefined) throw new Error('no pool')
    expect(wordFaces(pool)).toEqual(pool.rolls.map(value => (value === 1 ? 'fire' : 'ice')))
    expect(wordFaces(pool)).toHaveLength(3)
  })

  test.each(['2d6', '2d{2,3,5}', '4d{fire,ice}S{2}'])(
    '%s has a total, so there are none',
    notation => {
      const [pool] = roll(toNotation(notation)).rolls
      if (pool === undefined) throw new Error('no pool')
      expect(wordFaces(pool)).toBeUndefined()
    }
  )
})
