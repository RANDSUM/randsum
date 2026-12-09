import { describe, expect, test } from 'bun:test'
import { findRemoteTable, tablePath, tableText } from '../../src/lib/remoteTables'

const TABLES = [
  { name: 'A', meta: { title: 'Alpha' }, table: { '1-20': { label: 'Any' } } },
  { name: 'B', table: 'no rows' }
]

describe('remote table readers', () => {
  test('findRemoteTable returns the entry and its rows', () => {
    expect(findRemoteTable(TABLES, 'name', 'A', 'table')?.rows).toEqual({
      '1-20': { label: 'Any' }
    })
  })

  test('findRemoteTable is undefined for no match, no rows or no list', () => {
    expect(findRemoteTable(TABLES, 'name', 'Z', 'table')).toBeUndefined()
    expect(findRemoteTable(TABLES, 'name', 'B', 'table')).toBeUndefined()
    expect(findRemoteTable(undefined, 'name', 'A', 'table')).toBeUndefined()
  })

  test('tablePath reads a record and tableText reads text, by dotted path', () => {
    const [entry] = TABLES
    if (entry === undefined) throw new Error('fixture')
    expect(tablePath(entry, 'meta')).toEqual({ title: 'Alpha' })
    expect(tablePath(entry, 'name')).toEqual({})
    expect(tableText(entry, 'meta.title')).toBe('Alpha')
    expect(tableText(entry, 'meta')).toBe('')
  })
})
