import { describe, expect, test } from 'bun:test'
import { roll } from '../src/roll'
import { notation as toNotation } from '../src/validate'
import { exceedsLimits, wordFaces } from '../src/results'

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
    const [pool] = roll(toNotation('3d{fire,ice}')).rolls
    if (pool === undefined) throw new Error('no pool')
    expect(wordFaces(pool)).toEqual(pool.rolls.map(value => (value === 1 ? 'fire' : 'ice')))
    expect(wordFaces(pool)).toHaveLength(3)
  })

  test.each(['2d6', '2d{2,3,5}'])('%s has a total, so there are none', notation => {
    const [pool] = roll(toNotation(notation)).rolls
    if (pool === undefined) throw new Error('no pool')
    expect(wordFaces(pool)).toBeUndefined()
  })
})
