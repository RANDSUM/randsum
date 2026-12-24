import { describe, expect, test } from 'bun:test'
import { suggestNotationFix } from '../../src/notation/suggestions'
import { validateNotation } from '../../src/notation/validateNotation'

const FIXED: readonly (readonly [string, string])[] = [
  // Spaces between tokens
  ['4 d 6', '4d6'],
  ['3\td\t8', '3d8'],
  ['4d6 L', '4d6L'],
  ['2d6 L + 3', '2d6L+3'],
  // A sign with nothing after it
  ['1d20+', '1d20'],
  // A missing d
  ['46', '4d6'],
  ['108', '10d8'],
  ['220', '2d20'],
  ['2620', '26d20'],
  ['46+3', '4d6+3'],
  // Spellings from other dice tools
  ['4d6ro<=2', '4d6ro{<=2}'],
  ['4d6!>5', '4d6!{>5}'],
  ['5d10>=7', '5d10S{7}'],
  // Foundry spellings are valid notation, so only their spaces need fixing
  ['2d20 kh1', '2d20kh1'],
  ['4d6 dl1', '4d6dl1'],
  // Labels and faces keep the caller's own text
  ['2d6 [big dl]', '2d6[big dl]'],
  ['3d{a b, c d} L', '3d{a b, c d}L']
]

const NO_FIX = [
  // Already valid: the spelling is not the problem
  'd6',
  '2d6+3',
  // Whitespace around an operator is valid (Section 8.2)
  '2d6 + 3',
  // Foundry VTT spellings read as they do in Foundry (Section 8.9)
  '4d6dl1',
  '4d6r1',
  '5d10cs>=7',
  // Too many dice: spelled right, and no respelling helps
  '99999d6',
  '99999 d 6',
  // Dropping the part it cannot read would roll something else
  'd20 adv',
  '2d6XYZ',
  '4d20!!!invalid',
  // Could mean "over 7" or "7 and up"
  '5d10>7',
  // Checks the total, not each die
  '1d20+5>=15',
  // A plain number before a die is not a die
  '14+1d6',
  '18-1d4',
  '6',
  '11',
  'hello',
  '',
  '   ',
  '!!!'
]

describe('suggestNotationFix', () => {
  test.each(FIXED)('%j becomes %j', (input, expected) => {
    expect(validateNotation(input).valid).toBe(false)
    expect(suggestNotationFix(input)).toBe(expected)
    expect(validateNotation(expected).valid).toBe(true)
  })

  test.each(NO_FIX)('%j has no suggestion', input => {
    expect(suggestNotationFix(input)).toBeUndefined()
  })

  test('stays fast on long hostile input', () => {
    const start = performance.now()
    suggestNotationFix('{['.repeat(50_000))
    expect(performance.now() - start).toBeLessThan(1000)
  })
})
