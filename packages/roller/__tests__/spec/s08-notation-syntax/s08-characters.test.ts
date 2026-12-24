import { describe, expect, test } from 'bun:test'
import { isDiceNotation, validateNotation } from '../../../src/validate'
import { roll } from '../../../src/roll'
import { suggestNotationFix } from '../../../src/notation/suggestions'
import { NotationParseError, ValidationError } from '../../../src/errors'
import { trimWhitespace } from '../../../src/notation/text'
import type { DiceNotation } from '../../../src/notation/types'
import { notationToOptions } from '../../../src/notation/parse/notationToOptions'

// RDN 8 and 8.2: the characters a notation string may hold, and what is whitespace.
describe('S08 — characters and whitespace', () => {
  describe('only space, tab, CR and LF are whitespace (8.2)', () => {
    test.each([' 2d6', '2d6 ', '\t2d8\t', '\n4d6\r\n'])('%j is trimmed', notation => {
      expect(isDiceNotation(notation)).toBe(true)
    })

    test.each([
      ['\uFEFF2d6', 0],
      ['4d6L\u00A0', 4],
      ['\u20002d6', 0],
      ['2d6\u3000', 3],
      ['2d6\u2028', 3]
    ])('%j is rejected at %i, not trimmed', (notation, position) => {
      const result = validateNotation(notation)
      expect(result.valid).toBe(false)
      if (!result.valid) expect(result.error.position).toBe(position)
      expect(() => roll(notation as DiceNotation)).toThrow(ValidationError)
    })

    test('a no-break space inside a face is kept as text', () => {
      expect(roll('d{\u00A0a}').values).toEqual(['\u00A0a'])
    })

    test('a suggestion never treats a byte order mark as valid', () => {
      expect(suggestNotationFix('\uFEFF2d6')).toBe('2d6')
    })

    test('trimWhitespace strips only the four RDN characters', () => {
      expect(trimWhitespace(' \t\r\nx\n\r\t ')).toBe('x')
      expect(trimWhitespace('\u00A0x\uFEFF')).toBe('\u00A0x\uFEFF')
      expect(trimWhitespace(' \t ')).toBe('')
    })

    test('trimWhitespace handles a million trailing spaces without deep recursion', () => {
      expect(trimWhitespace(`1d6${' '.repeat(1_000_000)}`)).toBe('1d6')
      expect(validateNotation(`1d6${' '.repeat(1_000_000)}`).valid).toBe(true)
    })
  })

  describe('annotation and face text (8)', () => {
    test.each([
      ['4d6[a\u0000b]', 5],
      ['4d6[a\nb]', 5],
      ['4d6[a\rb]', 5],
      ['2d6[a\tb]', 5],
      ['2d6[a\u007Fb]', 5],
      ['2d6[a\u0085b]', 5],
      ['2d6[\uFFFF]', 4],
      ['2d6[\uFDD0]', 4],
      ['2d6[\u{1FFFE}]', 4],
      ['2d6[a\u2028b]', 5],
      ['2d6[a\u2029b]', 5],
      ['d{a\u0085,b}', 3],
      ['d{a,\tb}', 4],
      ['2d{x,\ny}', 5],
      ['1d20+2d6[\u0007]', 9]
    ])('%j is rejected at %i', (notation, position) => {
      const result = validateNotation(notation)
      expect(result.valid).toBe(false)
      if (!result.valid) expect(result.error.position).toBe(position)
      expect(() => roll(notation as DiceNotation)).toThrow(ValidationError)
    })

    test('the parse error names the code point', () => {
      expect(() => notationToOptions('d{a\u0085,b}')).toThrow(/Face text cannot hold U\+0085/)
      expect(() => notationToOptions('2d6[a\nb]')).toThrow(/Annotation text cannot hold U\+000A/)
    })

    test.each([
      '2d6[fire damage]',
      '2d6[\u00E9p\u00E9e]',
      '2d6[\u{1F525}]',
      '2d6[\u202Efire]',
      '2d6[\uFDCF\uFDF0\uFFFD]',
      '2d6[\u{10FFFD}]',
      'd{ fire , ice }',
      'd{\u00A0}'
    ])('%j is accepted', notation => {
      expect(isDiceNotation(notation)).toBe(true)
    })
  })

  describe('ill-formed input is rejected, not repaired (8)', () => {
    test.each([
      ['2d6[\uD800]', 4],
      ['2d6[a\uDC00]', 5],
      ['\uD8002d6', 0]
    ])('a lone surrogate in %j is rejected at %i', (notation, position) => {
      const result = validateNotation(notation)
      expect(result.valid).toBe(false)
      if (!result.valid) expect(result.error.position).toBe(position)
      expect(() => roll(notation as DiceNotation)).toThrow(ValidationError)
    })

    test('a paired surrogate is one scalar value and is accepted', () => {
      expect(isDiceNotation('2d6[\uD83D\uDD25]')).toBe(true)
    })
  })

  test('notationToOptions throws NotationParseError with the position', () => {
    try {
      notationToOptions('2d6[a\nb]')
      throw new Error('expected a throw')
    } catch (error) {
      expect(error).toBeInstanceOf(NotationParseError)
      expect((error as NotationParseError).context?.position).toBe(5)
    }
  })
})
