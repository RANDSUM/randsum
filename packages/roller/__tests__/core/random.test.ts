import { describe, expect, test } from 'bun:test'
import { createSeededRandom } from '../../src/random'

const firstDie = (seed: number, sides: number): number =>
  Math.floor(createSeededRandom(seed)() * sides) + 1

describe('createSeededRandom', () => {
  test('the same seed gives the same sequence', () => {
    const a = createSeededRandom(42)
    const b = createSeededRandom(42)
    const run = (f: () => number): number[] => Array.from({ length: 50 }, () => f())
    expect(run(a)).toEqual(run(b))
  })

  test('every number is in [0, 1), for negative, large and fractional seeds too', () => {
    for (const seed of [0, -1, -(2 ** 40), 2 ** 32, 2 ** 53 - 1, 1.5, Number.NaN]) {
      const random = createSeededRandom(seed)
      for (const _ of Array.from({ length: 1000 })) {
        const value = random()
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThan(1)
      }
    }
  })

  test('nearby seeds give unrelated first dice', () => {
    // A bare LCG gave seeds 0 to 19 all the same first d6; neighbors now match about 1 time in 6
    const dice = Array.from({ length: 600 }, (_, seed) => firstDie(seed, 6))
    const repeats = dice.filter((die, i) => i > 0 && die === dice[i - 1]).length
    expect(repeats).toBeGreaterThan(60)
    expect(repeats).toBeLessThan(140)
    const counts = [1, 2, 3, 4, 5, 6].map(face => dice.filter(die => die === face).length)
    counts.forEach(count => expect(count).toBeGreaterThan(60))
  })

  test('seeds that differ above 32 bits give different sequences', () => {
    expect(createSeededRandom(2 ** 32 + 5)()).not.toBe(createSeededRandom(5)())
  })
})
