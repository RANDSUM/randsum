import { describe, expect, test } from 'bun:test'
import * as fc from 'fast-check'
import { roll as rollOn } from '@randsum/games/salvageunion'
import { ROLLABLE_NAMES, SU_TABLES } from './suTables'

const ROLLABLE_TABLE_NAMES = ROLLABLE_NAMES
const roll = (tableName: string): ReturnType<typeof rollOn> =>
  rollOn({ tableName, tables: SU_TABLES })

describe('roll property-based tests', () => {
  test('total is always in the range 1-20', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ROLLABLE_TABLE_NAMES), _tableName => {
        const { total } = roll(_tableName)
        return total >= 1 && total <= 20
      })
    )
  })

  test('result always has required fields', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ROLLABLE_TABLE_NAMES), _tableName => {
        const { result } = roll(_tableName)
        return (
          typeof result.key === 'string' &&
          typeof result.label === 'string' &&
          (result.description === undefined || typeof result.description === 'string') &&
          typeof result.tableName === 'string' &&
          typeof result.table === 'object' &&
          typeof result.roll === 'number'
        )
      })
    )
  })

  test('result.tableName always matches the tableName argument', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ROLLABLE_TABLE_NAMES), tableName => {
        const { result } = roll(tableName)
        return result.tableName === tableName
      })
    )
  })

  test('result.roll always equals total', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ROLLABLE_TABLE_NAMES), _tableName => {
        const { total, result } = roll(_tableName)
        return result.roll === total
      })
    )
  })

  test('never throws for valid table names', () => {
    fc.assert(
      fc.property(fc.constantFrom(...ROLLABLE_TABLE_NAMES), _tableName => {
        expect(() => roll(_tableName)).not.toThrow()
        return true
      }),
      { numRuns: 50 }
    )
  })
})
