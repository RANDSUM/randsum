import { describe, expect, test } from 'bun:test'
import { roll, validateNotation } from '../../src'
import { ValidationError } from '../../src/errors'
import type { DiceNotation } from '../../src/types'

describe('string faces stand alone', () => {
  test.each(['2d{a,b}+1d6', '2d{a,b}x2'])('%s is invalid and does not roll', notation => {
    expect(validateNotation(notation).valid).toBe(false)
    expect(() => roll(notation as DiceNotation)).toThrow(ValidationError)
  })

  test('across arguments too', () => {
    expect(() => roll('2d{a,b}', '1d6')).toThrow(ValidationError)
  })

  test.each(['2d{a,b}', '2d{1,2}+1d6'])('%s still rolls', notation => {
    expect(validateNotation(notation).valid).toBe(true)
    expect(() => roll(notation as DiceNotation)).not.toThrow()
  })
})
