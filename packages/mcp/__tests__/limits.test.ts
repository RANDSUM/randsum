import { describe, expect, test } from 'bun:test'
import { rollNotation } from '../src/tools/roll'
import { validateNotationInput } from '../src/tools/validate'

describe('roll limits', () => {
  test('refuse too many dice, pools or sides when rolling and when validating', () => {
    for (const notation of ['1001d6', '100d6x100', '1d6x101', '1d1000000Ux100']) {
      expect(() => rollNotation({ notation })).toThrow(/^At most/)
      expect(validateNotationInput({ notation })).toMatchObject({ valid: false })
    }
  })

  test('stop a roll that would explode forever', () => {
    expect(() => rollNotation({ notation: '100d6!{>0}' })).toThrow('random draws')
  })

  test('leave an ordinary seeded roll as it was', () => {
    expect(rollNotation({ notation: '1000d6', seed: 1 }).total).toBeGreaterThan(1000)
    expect(rollNotation({ notation: '4d6L', seed: 7 })).toEqual(
      rollNotation({ notation: '4d6L', seed: 7 })
    )
  })
})
