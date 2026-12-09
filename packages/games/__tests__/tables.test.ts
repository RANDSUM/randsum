import { describe, expect, test } from 'bun:test'
import { findRow, rollColumnsTable, rollTable, rowBounds } from '@randsum/games/tables'
import { createSeededRandom } from '@randsum/roller/random'
import { STRESS_ITERATIONS } from './stressIterations'

const CORE = {
  type: 'standard',
  '1': 'Cascade Failure',
  '2-5': 'Failure',
  '6-10': 'Tough Choice',
  '11-19': 'Success',
  '20': 'Nailed It'
} as const

const top = (): number => 0.9999
const bottom = (): number => 0

describe('rowBounds', () => {
  test('reads totals and ranges, and ignores other keys', () => {
    expect(rowBounds('20')).toEqual({ min: 20, max: 20 })
    expect(rowBounds('11-19')).toEqual({ min: 11, max: 19 })
    expect(rowBounds('3–5')).toEqual({ min: 3, max: 5 })
    expect(rowBounds('type')).toBeUndefined()
  })
})

describe('findRow', () => {
  test('finds the row whose range covers the total', () => {
    expect(findRow(CORE, 7)).toEqual({ key: '6-10', row: 'Tough Choice' })
    expect(findRow(CORE, 21)).toBeUndefined()
  })
})

describe('rollTable', () => {
  test('rolls a d20 and lands on a row', () => {
    Array.from({ length: STRESS_ITERATIONS }).forEach(() => {
      const r = rollTable(CORE)
      expect(r.kind).toBe('row')
      expect(r.total).toBeGreaterThanOrEqual(1)
      expect(r.total).toBeLessThanOrEqual(20)
      expect(r.dice).toEqual([r.total])
      if (r.kind === 'row') expect(findRow(CORE, r.total)?.row).toBe(r.row)
    })
  })

  test('takes its dice from randomFn', () => {
    expect(rollTable(CORE, { randomFn: top })).toMatchObject({ key: '20', row: 'Nailed It' })
    expect(rollTable(CORE, { randomFn: bottom })).toMatchObject({
      key: '1',
      row: 'Cascade Failure'
    })
    const a = rollTable(CORE, { randomFn: createSeededRandom(3) })
    const b = rollTable(CORE, { randomFn: createSeededRandom(3) })
    expect(a.total).toBe(b.total)
  })

  test('a sparse table lands on no row', () => {
    const dramatic = { '20': 'The reactor goes critical' }
    expect(rollTable(dramatic, { randomFn: bottom }).kind).toBe('none')
    expect(rollTable(dramatic, { randomFn: top }).kind).toBe('row')
  })

  test('sums several dice for a summed table', () => {
    const loot = { '3-12': 'Common', '13-24': 'Uncommon', '25-36': 'Rare' }
    const r = rollTable(loot, { dice: { quantity: 3, sides: 12 }, randomFn: top })
    expect(r.dice).toEqual([12, 12, 12])
    expect(r).toMatchObject({ total: 36, kind: 'row', row: 'Rare' })
  })
})

describe('rollColumnsTable', () => {
  const callsign = {
    '1-10': { '1-10': 'Ash', '11-20': 'Bolt' },
    '11-20': { '1-10': 'Crow', '11-20': 'Dusk' }
  }

  test('the first roll picks the column, the second the row', () => {
    const r = rollColumnsTable(callsign, { randomFn: top })
    expect(r).toMatchObject({
      kind: 'row',
      column: { total: 20, key: '11-20' },
      entry: { total: 20, key: '11-20' },
      row: 'Dusk'
    })
    expect(r.rolls).toHaveLength(2)
  })

  test('always lands on a row of a full table', () => {
    Array.from({ length: 200 }).forEach(() => {
      expect(rollColumnsTable(callsign).kind).toBe('row')
    })
  })

  test('a column that is not there is no row', () => {
    const r = rollColumnsTable({ '20': { '1-20': 'x' } }, { randomFn: bottom })
    expect(r).toMatchObject({ kind: 'none', column: { total: 1, key: undefined } })
  })
})
