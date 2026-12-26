import { describe, expect, test } from 'bun:test'
import { NOTATION_DOCS } from '../../src/docs'
import { roll } from '../../src/roll'
import { isDiceNotation } from '../../src/notation/isDiceNotation'
import { notationToOptions } from '../../src/core/notation'
import type { DiceNotation } from '../../src/notation/types'

/**
 * Detect whether a notation string is a full rollable expression (e.g. "3d6!")
 * vs a bare modifier fragment (e.g. "!" or "L"). Only full notations can be
 * passed to roll() and isDiceNotation().
 */
const isFullNotation = (s: string): boolean =>
  /\d+[dD]\d+/.test(s) ||
  /^\d*[dD]%$/.test(s) ||
  /^\d*[dD][fF]/.test(s) ||
  /^\d*[zZ]\d+$/.test(s) ||
  /^\d*[gG]\d+$/.test(s) ||
  /^\d*[dD]{2}\d+$/.test(s) ||
  /^\d*[dD]\{[^}]+\}$/.test(s)

describe('Rosetta Stone — notation examples', () => {
  for (const [, doc] of Object.entries(NOTATION_DOCS)) {
    describe(doc.title, () => {
      for (const example of doc.examples) {
        if (!isFullNotation(example.notation)) {
          test.skip(`fragment "${example.notation}" — not a standalone notation`, () => {})
          continue
        }

        test(`notation "${example.notation}" is valid and rollable`, () => {
          expect(isDiceNotation(example.notation)).toBe(true)

          const result = roll(example.notation as DiceNotation)
          expect(result.rolls.length).toBeGreaterThanOrEqual(1)
          // String faces have no total (RDN 4.2); every other die has a number
          const strings = result.rolls.some(r => r.parameters.faces !== undefined)
          expect(typeof result.total).toBe(strings ? 'object' : 'number')
          if (strings) expect(result.total).toBeNull()
        })

        test(`notation "${example.notation}" result has expected dice count`, () => {
          const parsed = notationToOptions(example.notation)
          const firstParsed = parsed[0]
          if (firstParsed === undefined) return

          const expectedQuantity = firstParsed.quantity ?? 1
          const result = roll(example.notation as DiceNotation)
          const firstRoll = result.rolls[0]
          if (firstRoll === undefined) return

          // Geometric dice roll again on the maximum — initialRolls.length is variable by design
          if (firstRoll.parameters.geometric) return

          expect(firstRoll.initialRolls.length).toBe(expectedQuantity)
        })
      }
    })
  }
})

describe('Cap — floor/ceiling clamp range (S3 regression)', () => {
  test('4d20C{<3,>18} rolls', () => {
    const result = roll('4d20C{<3,>18}')
    expect(result.rolls.length).toBeGreaterThanOrEqual(1)
    expect(typeof result.total).toBe('number')
  })
})
