import { describe, expect, test } from 'bun:test'
import { optionsToNotation, roll, validateNotation } from '../../src'
import { diceMaximum } from '../../src/results'

// Each roll below draws the lowest face, so totals are fixed.
const lowest = { randomFn: (): number => 0 }

describe('RDN 0.11.0 expressions: what the records and validation say', () => {
  test('a sign after an operator is rejected with whitespace between them too', () => {
    for (const notation of ['1d6 + -2', '1d6 * -2', '1d6 - -2', '1d6 * +2']) {
      expect(validateNotation(notation).valid).toBe(false)
    }
    expect(validateNotation('1d6 + (-2)').valid).toBe(true)
  })

  test('validation names the arithmetic its dice alone do not show', () => {
    const result = validateNotation('(1d8 + 4) * 2')
    expect(result.valid && result.expression).toBe('(1d8+4)*2')
    const plain = validateNotation('1d20+5')
    expect(plain.valid && plain.expression).toBeUndefined()
  })

  test('string faces under parentheses or arithmetic are invalid, as roll() says', () => {
    for (const notation of ['2d{a,b}+1', '(2d{a,b})']) {
      expect(validateNotation(notation).valid).toBe(false)
      expect(() => roll(notation as '(2d{a,b})')).toThrow()
    }
  })

  test("a pool group's positional Drop count is between 1 and its members", () => {
    expect(validateNotation('{1d6,1d8}L3').valid).toBe(false)
    expect(validateNotation('{1d6,1d8}L0').valid).toBe(false)
    expect(validateNotation('{1d6,1d8}L2').valid).toBe(true)
  })

  test("a record's notation rolls what the record rolled", () => {
    for (const notation of ['1d20-1d6+3', '2+1d6', '1d20-1d6*2+5', '-1d4+1d6+2'] as const) {
      for (const record of roll(notation, lowest).rolls) {
        // A later pool's record leaves its sign to `parameters.arithmetic`.
        const again = roll(record.notation, lowest).total
        const signed =
          record.parameters.arithmetic === 'subtract' && !record.notation.startsWith('-')
            ? -again
            : again
        expect(signed).toBe(record.appliedTotal)
      }
    }
  })

  test('options with arithmetic in key order format to notation of the same roll', () => {
    const cases = [
      { sides: 6, quantity: 1, modifiers: { plus: 3, multiply: 2 } },
      { sides: 6, quantity: 1, modifiers: { multiply: 2, plus: 3 } },
      { sides: 6, quantity: 1, arithmetic: 'subtract' as const, modifiers: { plus: 2 } },
      { sides: 6, quantity: 2, modifiers: { minus: 1, integerDivide: 2 } }
    ]
    for (const options of cases) {
      expect(roll(optionsToNotation(options), lowest).total).toBe(roll(options, lowest).total)
    }
    expect(
      String(optionsToNotation({ sides: 6, quantity: 1, modifiers: { plus: 3, multiply: 2 } }))
    ).toBe('(1d6+3)*2')
  })

  test('with every die subtracted, the numbers stay in the expression', () => {
    for (const notation of ['-1d4+2', '2-1d6', '-1d6*2+5', '-1d6-1d4+5'] as const) {
      const result = validateNotation(notation)
      expect(result.valid && result.expression).toBe(notation)
      // No record carries a number the notation adds, with either sign.
      for (const record of roll(notation, lowest).rolls) {
        expect(
          record.parameters.modifiers.plus ?? record.parameters.modifiers.minus
        ).toBeUndefined()
      }
    }
    expect(roll('-1d4+2', lowest).total).toBe(1)
    expect(roll('-(1d6+2)', lowest).total).toBe(-3)
  })

  test('diceMaximum subtracts a die the expression subtracts', () => {
    expect(diceMaximum(roll('2d8-(1d4)'))).toBe(diceMaximum(roll('2d8-1d4')))
    expect(diceMaximum(roll('2d8-(1d4)'))).toBe(15)
  })
})
