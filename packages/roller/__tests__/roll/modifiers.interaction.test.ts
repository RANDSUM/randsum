import { describe, expect, test } from 'bun:test'
import { roll } from '../../src/roll'

describe('modifier interactions', () => {
  describe('drop + keep on same pool', () => {
    test('drop 1 lowest (priority 20) then keep 2 highest (priority 21) from 4d6 = 2 dice', () => {
      const result = roll({
        sides: 6,
        quantity: 4,
        modifiers: { drop: { lowest: 1 }, keep: { highest: 2 } }
      })
      expect(result.rolls[0]?.rolls.length).toBe(2)
    })
  })

  describe('notation with one modifier split by another', () => {
    test('a negative plus and a minus with a total modifier between them throw', () => {
      expect(() =>
        roll({ sides: 6, quantity: 4, modifiers: { plus: -3, multiply: 2, minus: 1 } })
      ).toThrow(/next to each other/)
      expect(
        String(
          roll({ sides: 6, quantity: 4, modifiers: { plus: -3, minus: 1, multiply: 2 } }).rolls[0]
            ?.notation
        )
      ).toBe('(4d6-3-1)*2')
      // Sort only orders the dice, so it does not come between them
      expect(() =>
        roll({
          sides: 6,
          quantity: 4,
          modifiers: { plus: -2, sort: 'asc', minus: 1 }
        })
      ).not.toThrow()
    })

    test('4d6!L! is rejected: read left to right it explodes twice', () => {
      expect(() => roll('4d6!L!')).toThrow(/not valid dice notation/)
    })

    test('a Keep then a Drop that leaves no dice throws', () => {
      expect(() => roll('2d20K1H')).toThrow(/Cannot drop 1 of the 1 dice kept/)
      expect(() => roll('4d6K2L2')).toThrow(/Cannot drop 2 of the 2 dice kept/)
      expect(roll('4d6K2L').rolls[0]?.rolls).toHaveLength(1)
      expect(roll('2d20HK1').rolls[0]?.rolls).toHaveLength(1)
    })

    test('a wild die after a drop or keep throws: it could be the die removed', () => {
      expect(() => roll('5d6LW')).toThrow(/not valid dice notation/)
      expect(() => roll('5d6K3W')).toThrow(/not valid dice notation/)
      expect(() =>
        roll({ sides: 6, quantity: 5, modifiers: { drop: { lowest: 1 }, wildDie: true } })
      ).toThrow(/could remove it/)
      expect(roll('5d6WL').rolls[0]?.rolls.length).toBeGreaterThanOrEqual(2)
    })

    test('5d6KmL drops the lowest two and the highest one', () => {
      const result = roll('5d6KmL')
      expect(result.rolls[0]?.rolls).toHaveLength(2)
    })
  })

  describe('arithmetic modifier ordering', () => {
    test('multiply (*) applies before plus, multiplyTotal (**) applies last', () => {
      const result = roll({
        sides: 1,
        quantity: 2,
        modifiers: { multiply: 3, plus: 4, multiplyTotal: 2 }
      })
      expect(result.total).toBe(20)
    })
  })

  describe('explode + drop interaction', () => {
    test('drop applies after explosions, leaving at least 3 dice in pool', () => {
      const result = roll({
        sides: 6,
        quantity: 4,
        modifiers: { explode: true, drop: { lowest: 1 } }
      })
      expect(result.rolls[0]?.rolls.length).toBeGreaterThanOrEqual(3)
    })
  })

  describe('count + arithmetic', () => {
    test('arithmetic applies after count: 4d1 count>=1 + 2 = 6', () => {
      const result = roll({
        sides: 1,
        quantity: 4,
        modifiers: { count: { greaterThanOrEqual: 1 }, plus: 2 }
      })
      // count finds 4 successes, then plus adds 2 = 6
      expect(result.total).toBe(6)
    })

    test('count with deduct subtracts botches', () => {
      const result = roll({
        sides: 1,
        quantity: 4,
        modifiers: { count: { greaterThanOrEqual: 6, lessThanOrEqual: 1, deduct: true } }
      })
      expect(result.total).toBe(-4)
    })
  })

  describe('unique + reroll', () => {
    test('unique and reroll can coexist without error on valid input', () => {
      const result = roll({
        sides: 6,
        quantity: 3,
        // Reroll first: a Unique written before it could see its reroll repeat a die
        modifiers: { reroll: { exact: [1] }, unique: true }
      })
      const rolls = result.rolls[0]?.rolls ?? []
      const uniqueSet = new Set(rolls)
      expect(uniqueSet.size).toBe(rolls.length)
    })
  })

  describe('cap + reroll priority', () => {
    test('cap (priority 10) applies before reroll (priority 40), so reroll sees capped values', () => {
      const result = roll({
        sides: 1,
        quantity: 2,
        modifiers: { cap: { greaterThan: 0 }, reroll: { exact: [1] } }
      })
      expect(result).toBeDefined()
      expect(result.total).toBe(0)
    })
  })
})
