import { describe, expect, test } from 'bun:test'
import { NotationParseError } from '../../src/errors'
import { notationToOptions } from '../../src/notation/parse/notationToOptions'

describe('notationToOptions', () => {
  describe('basic dice notation', () => {
    test('parses simple dice notation', () => {
      const [result] = notationToOptions('1d6')

      expect(result?.quantity).toBe(1)
      expect(result?.sides).toBe(6)
    })

    test('parses multiple dice notation', () => {
      const [result] = notationToOptions('4d8')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(8)
    })

    test('parses uppercase notation', () => {
      const [result] = notationToOptions('2D20')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(20)
    })

    test('parses large numbers', () => {
      const [result] = notationToOptions('999d100')

      expect(result?.quantity).toBe(999)
      expect(result?.sides).toBe(100)
    })

    test('throws a positioned NotationParseError on invalid notation', () => {
      expect(() => notationToOptions('0d0')).toThrow(NotationParseError)
      const error = ((): unknown => {
        try {
          notationToOptions('2d6+0d0')
        } catch (e) {
          return e
        }
        return undefined
      })()
      expect(error).toBeInstanceOf(NotationParseError)
      expect((error as NotationParseError).context?.position).toBe(3)
    })
  })

  describe('arithmetic modifiers', () => {
    test('parses plus modifier', () => {
      const [result] = notationToOptions('2d6+3')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.plus).toBe(3)
    })

    test('parses minus modifier', () => {
      const [result] = notationToOptions('3d8-2')

      expect(result?.quantity).toBe(3)
      expect(result?.sides).toBe(8)
      expect(result?.modifiers?.minus).toBe(2)
    })

    test('parses multiple arithmetic modifiers', () => {
      const [result] = notationToOptions('1d20+5-2+1')

      expect(result?.quantity).toBe(1)
      expect(result?.sides).toBe(20)
      // The arithmetic folds into one constant: 5 - 2 + 1.
      expect(result?.modifiers).toEqual({ plus: 4 })
    })

    test('parses large arithmetic values', () => {
      const [result] = notationToOptions('1d6+100-50')

      expect(result?.quantity).toBe(1)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers).toEqual({ plus: 50 })
    })
  })

  describe('drop modifiers', () => {
    test('parses drop lowest', () => {
      const [result] = notationToOptions('4d6L')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.drop?.lowest).toBe(1)
    })

    test('parses drop highest', () => {
      const [result] = notationToOptions('2d20H')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(20)
      expect(result?.modifiers?.drop?.highest).toBe(1)
    })

    test('parses drop lowest with count', () => {
      const [result] = notationToOptions('5d6L2')

      expect(result?.quantity).toBe(5)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.drop?.lowest).toBe(2)
    })

    test('parses drop highest with count', () => {
      const [result] = notationToOptions('3d20H1')

      expect(result?.quantity).toBe(3)
      expect(result?.sides).toBe(20)
      expect(result?.modifiers?.drop?.highest).toBe(1)
    })

    test('parses both drop lowest and highest', () => {
      const [result] = notationToOptions('6d6LH')

      expect(result?.quantity).toBe(6)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.drop?.lowest).toBe(1)
      expect(result?.modifiers?.drop?.highest).toBe(1)
    })
  })

  describe('exploding dice', () => {
    test('parses basic exploding dice', () => {
      const [result] = notationToOptions('3d6!')

      expect(result?.quantity).toBe(3)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.explode).toBe(true)
    })

    test('parses exploding dice with other modifiers', () => {
      const [result] = notationToOptions('2d8!+2')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(8)
      expect(result?.modifiers?.explode).toBe(true)
      expect(result?.modifiers?.plus).toBe(2)
    })
  })

  describe('reroll modifiers', () => {
    test('parses reroll exact values', () => {
      const [result] = notationToOptions('4d6R{1}')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.reroll?.exact).toContain(1)
    })

    test('parses reroll multiple exact values', () => {
      const [result] = notationToOptions('3d8R{1,2}')

      expect(result?.quantity).toBe(3)
      expect(result?.sides).toBe(8)
      expect(result?.modifiers?.reroll?.exact).toContain(1)
      expect(result?.modifiers?.reroll?.exact).toContain(2)
    })

    test('parses reroll less than', () => {
      const [result] = notationToOptions('2d10R{<3}')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(10)
      expect(result?.modifiers?.reroll?.lessThan).toBe(3)
    })

    test('parses reroll greater than', () => {
      const [result] = notationToOptions('1d20R{>18}')

      expect(result?.quantity).toBe(1)
      expect(result?.sides).toBe(20)
      expect(result?.modifiers?.reroll?.greaterThan).toBe(18)
    })
  })

  describe('unique modifier', () => {
    test('parses basic unique modifier', () => {
      const [result] = notationToOptions('5d20U')

      expect(result?.quantity).toBe(5)
      expect(result?.sides).toBe(20)
      expect(result?.modifiers?.unique).toBe(true)
    })

    test('parses unique with not-unique values', () => {
      const [result] = notationToOptions('4d6U{1}')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.unique).toEqual({ notUnique: [1] })
    })

    test('parses unique with multiple not-unique values', () => {
      const [result] = notationToOptions('3d8U{1,2}')

      expect(result?.quantity).toBe(3)
      expect(result?.sides).toBe(8)
      expect(result?.modifiers?.unique).toEqual({ notUnique: [1, 2] })
    })
  })

  describe('cap modifiers', () => {
    test('parses cap greater than', () => {
      const [result] = notationToOptions('4d20C{>18}')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(20)
      expect(result?.modifiers?.cap?.greaterThan).toBe(18)
    })

    test('parses cap less than', () => {
      const [result] = notationToOptions('3d6C{<2}')

      expect(result?.quantity).toBe(3)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.cap?.lessThan).toBe(2)
    })

    test('parses cap with multiple conditions', () => {
      const [result] = notationToOptions('2d10C{<3,>8}')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(10)
      expect(result?.modifiers?.cap?.lessThan).toBe(3)
      expect(result?.modifiers?.cap?.greaterThan).toBe(8)
    })
  })

  describe('replace modifiers', () => {
    test('parses basic replace modifier', () => {
      const [result] = notationToOptions('3d6V{1=6}')

      expect(result?.quantity).toBe(3)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.replace).toEqual([{ from: 1, to: 6 }])
    })

    test('parses multiple replace values', () => {
      const [result] = notationToOptions('2d8V{1=8,2=7}')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(8)
      expect(result?.modifiers?.replace).toEqual([
        { from: 1, to: 8 },
        { from: 2, to: 7 }
      ])
    })
  })

  describe('compounding dice', () => {
    test('parses basic compounding dice', () => {
      const [result] = notationToOptions('3d6!!')

      expect(result?.quantity).toBe(3)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.compound).toBe(true)
      expect(result?.modifiers?.explode).toBeUndefined()
    })

    test('parses compounding dice with depth', () => {
      const [result] = notationToOptions('2d8!!3')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(8)
      expect(result?.modifiers?.compound).toBe(3)
    })

    test('parses compounding dice with unlimited depth', () => {
      const [result] = notationToOptions('1d6!!0')

      expect(result?.quantity).toBe(1)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.compound).toBe(0)
    })

    test('parses compounding dice with other modifiers', () => {
      const [result] = notationToOptions('2d6!!+3')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.compound).toBe(true)
      expect(result?.modifiers?.plus).toBe(3)
    })
  })

  describe('penetrating dice', () => {
    test('parses basic penetrating dice', () => {
      const [result] = notationToOptions('3d6!p')

      expect(result?.quantity).toBe(3)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.penetrate).toBe(true)
      expect(result?.modifiers?.explode).toBeUndefined()
    })

    test('parses penetrating dice with depth', () => {
      const [result] = notationToOptions('2d8!p3')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(8)
      expect(result?.modifiers?.penetrate).toBe(3)
    })

    test('parses penetrating dice with unlimited depth', () => {
      const [result] = notationToOptions('1d6!p0')

      expect(result?.quantity).toBe(1)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.penetrate).toBe(0)
    })

    test('parses penetrating dice case insensitive', () => {
      const [result] = notationToOptions('2d6!P')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.penetrate).toBe(true)
    })

    test('parses penetrating dice with other modifiers', () => {
      const [result] = notationToOptions('2d6!p+3')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.penetrate).toBe(true)
      expect(result?.modifiers?.plus).toBe(3)
    })
  })

  describe('complex combinations', () => {
    test('parses multiple modifiers together', () => {
      const [result] = notationToOptions('4d6LR{1}!+3')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.drop?.lowest).toBe(1)
      expect(result?.modifiers?.reroll?.exact).toContain(1)
      expect(result?.modifiers?.explode).toBe(true)
      expect(result?.modifiers?.plus).toBe(3)
    })

    test('parses very complex notation', () => {
      const [result] = notationToOptions('6d8L2H1R{1,2}U!C{>7}+5-2')

      expect(result?.quantity).toBe(6)
      expect(result?.sides).toBe(8)
      expect(result?.modifiers?.drop?.lowest).toBe(2)
      expect(result?.modifiers?.drop?.highest).toBe(1)
      expect(result?.modifiers?.reroll?.exact).toContain(1)
      expect(result?.modifiers?.reroll?.exact).toContain(2)
      expect(result?.modifiers?.unique).toBe(true)
      expect(result?.modifiers?.explode).toBe(true)
      expect(result?.modifiers?.cap?.greaterThan).toBe(7)
      expect(result?.modifiers?.plus).toBe(3)
    })
  })

  describe('keep modifiers', () => {
    test('parses keep highest', () => {
      const [result] = notationToOptions('4d6K')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.keep?.highest).toBe(1)
    })

    test('parses keep highest with count', () => {
      const [result] = notationToOptions('4d6K3')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.keep?.highest).toBe(3)
    })

    test('parses keep lowest', () => {
      const [result] = notationToOptions('4d6kl')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.keep?.lowest).toBe(1)
    })

    test('parses keep lowest with count', () => {
      const [result] = notationToOptions('4d6kl2')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.keep?.lowest).toBe(2)
    })

    test('parses uppercase KL for keep lowest', () => {
      const [result] = notationToOptions('4d6KL2')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.keep?.lowest).toBe(2)
    })

    test('parses keep with other modifiers', () => {
      const [result] = notationToOptions('4d6K3+2')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.keep?.highest).toBe(3)
      expect(result?.modifiers?.plus).toBe(2)
    })
  })

  describe('reroll once (ro) modifier', () => {
    test('parses reroll once with exact value', () => {
      const [result] = notationToOptions('4d6ro{1}')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.reroll?.exact).toContain(1)
      expect(result?.modifiers?.reroll?.once).toBe(true)
    })

    test('parses reroll once with less than', () => {
      const [result] = notationToOptions('2d10ro{<3}')

      expect(result?.quantity).toBe(2)
      expect(result?.sides).toBe(10)
      expect(result?.modifiers?.reroll?.lessThan).toBe(3)
      expect(result?.modifiers?.reroll?.once).toBe(true)
    })

    test('parses reroll once with other modifiers', () => {
      const [result] = notationToOptions('4d6ro{1}+3')

      expect(result?.quantity).toBe(4)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.reroll?.exact).toContain(1)
      expect(result?.modifiers?.reroll?.once).toBe(true)
      expect(result?.modifiers?.plus).toBe(3)
    })
  })

  describe('keep middle (KM) modifier', () => {
    test('parses keep middle (drop 1 from each end)', () => {
      const [result] = notationToOptions('6d6KM')

      expect(result?.quantity).toBe(6)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.drop?.lowest).toBe(1)
      expect(result?.modifiers?.drop?.highest).toBe(1)
    })

    test('parses keep middle with count', () => {
      const [result] = notationToOptions('8d6KM2')

      expect(result?.quantity).toBe(8)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.drop?.lowest).toBe(2)
      expect(result?.modifiers?.drop?.highest).toBe(2)
    })

    test('parses keep middle with other modifiers', () => {
      const [result] = notationToOptions('6d6KM+3')

      expect(result?.quantity).toBe(6)
      expect(result?.sides).toBe(6)
      expect(result?.modifiers?.drop?.lowest).toBe(1)
      expect(result?.modifiers?.drop?.highest).toBe(1)
      expect(result?.modifiers?.plus).toBe(3)
    })
  })

  describe('repeated and overlapping tokens', () => {
    test.each(['4d6!L!', '4d6!V{1=2}!', '4d6L!L', '6d6K4!Km', '6d6Km!K4'])(
      '%s is rejected: a repeat split by another modifier would not run as written',
      notation => {
        expect(() => notationToOptions(notation)).toThrow(/write its repeats together/)
      }
    )

    test.each([
      '4d6+2L',
      '4d6+2L+2',
      '5d10+2S{7}',
      '4d6+1sa',
      '4d10dl1min3+2max8',
      '4d6+2ms{3}',
      '4d6+2ms5'
    ])('%s is rejected: arithmetic comes last', notation => {
      expect(() => notationToOptions(notation)).toThrow(/comes after arithmetic/)
    })

    test.each(['4d6ms{5}#{>3}', '5d10ms3cs>=8'])(
      '%s is rejected: the count would replace the margin',
      notation => {
        expect(() => notationToOptions(notation)).toThrow(/comes before a count/)
      }
    )

    test('arithmetic last, a new pool, a label and a repeat are all fine', () => {
      for (const notation of [
        '4d6L+2',
        '5d10S{7}+2',
        '1d20+2d6L',
        '2d6+3[fire]',
        '4d6L+2x6',
        '4d6ms10kh3',
        '4d6ms{10}L'
      ]) {
        expect(() => notationToOptions(notation)).not.toThrow()
      }
    })

    test.each(['4d6HD{>5}', '4d6LD{1}', '5d6KmD{1}'])(
      '%s is rejected: Drop applies conditions first, so a condition goes first',
      notation => {
        expect(() => notationToOptions(notation)).toThrow(
          /drops by condition after a drop by position/
        )
      }
    )

    test('4d6KmK drops the middle first, as written, then keeps', () => {
      const [result] = notationToOptions('4d6KmK')

      expect(Object.keys(result?.modifiers ?? {})).toEqual(['drop', 'keep'])
    })

    test('4d6L!K2 keeps Drop and Keep apart: each fills its own key and runs in place', () => {
      const [result] = notationToOptions('4d6L!K2')

      expect(Object.keys(result?.modifiers ?? {})).toEqual(['drop', 'explode', 'keep'])
    })

    test('2d6+1-2+3 folds the arithmetic into one constant', () => {
      const [result] = notationToOptions('2d6+1-2+3')

      expect(result?.modifiers).toEqual({ plus: 2 })
    })

    test('2d6+1*2+3 follows precedence, and 2d6*2*3 multiplies by 6', () => {
      expect(notationToOptions('2d6+1*2+3')[0]?.modifiers).toEqual({ plus: 5 })
      expect(notationToOptions('2d6*2*3')[0]?.modifiers).toEqual({ multiply: 6 })
    })

    test.each(['1d20+5x2+1d6', '5d10cs>=7*2df<2'])('%s is rejected', notation => {
      expect(() => notationToOptions(notation)).toThrow()
    })

    test('keep-middle and drop-lowest combine in either order', () => {
      const [kmFirst] = notationToOptions('5d6KmL')
      const [lFirst] = notationToOptions('5d6LKm')

      expect(kmFirst?.modifiers).toEqual({ drop: { lowest: 2, highest: 1 } })
      expect(lFirst?.modifiers).toEqual(kmFirst?.modifiers)
    })

    test('keep-highest and keep-middle both apply', () => {
      const [result] = notationToOptions('6d6KKm')

      expect(result?.modifiers).toEqual({
        keep: { highest: 1 },
        drop: { lowest: 1, highest: 1 }
      })
    })
  })

  describe('edge cases', () => {
    test('handles notation with no modifiers', () => {
      const [result] = notationToOptions('1d1')

      expect(result?.quantity).toBe(1)
      expect(result?.sides).toBe(1)
    })

    test('handles single character dice', () => {
      const [result] = notationToOptions('1d2')

      expect(result?.quantity).toBe(1)
      expect(result?.sides).toBe(2)
    })

    test('handles very large dice', () => {
      const [result] = notationToOptions('1d1000')

      expect(result?.quantity).toBe(1)
      expect(result?.sides).toBe(1000)
    })
  })

  describe('corner case', () => {
    test('handles complex multi-dice notation', () => {
      const results = notationToOptions('3d20!H+2D6U')
      expect(results.length).toBe(2)
    })
  })

  describe('return type validation', () => {
    test('returns proper RollOptions structure', () => {
      const [result] = notationToOptions('2d6+1')

      expect(typeof result?.quantity).toBe('number')
      expect(typeof result?.sides).toBe('number')

      expect(result).toHaveProperty('quantity')
      expect(result).toHaveProperty('sides')
    })

    test('modifiers object has correct structure when present', () => {
      const [result] = notationToOptions('4d6LR{1}!+3')

      if (result?.modifiers) {
        expect(typeof result.modifiers).toBe('object')

        if (result.modifiers.drop) {
          expect(typeof result.modifiers.drop).toBe('object')
        }

        if (result.modifiers.reroll) {
          expect(typeof result.modifiers.reroll).toBe('object')
        }

        if (result.modifiers.plus !== undefined) {
          expect(typeof result.modifiers.plus).toBe('number')
        }

        if (result.modifiers.explode !== undefined) {
          expect(typeof result.modifiers.explode).toBe('boolean')
        }
      }
    })
  })
})
