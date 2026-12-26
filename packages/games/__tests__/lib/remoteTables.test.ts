import { describe, expect, test } from 'bun:test'
import {
  fetchRemoteTables,
  findRemoteTable,
  tablePath,
  tableText
} from '../../src/lib/remoteTables'
import { SchemaError } from '../../src/lib/errors'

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

describe('fetchRemoteTables', () => {
  const never = (): Promise<Response> => new Promise<Response>(() => {})

  test('reads the list, at its data path', async () => {
    const tables = await fetchRemoteTables('https://example.com/t.json', 'data.tables', async () =>
      Response.json({ data: { tables: [{ name: 'A' }, 'skip'] } })
    )
    expect(tables).toEqual([{ name: 'A' }])
  })

  test('passes an abort signal to the fetch', async () => {
    const seen: { signal?: AbortSignal } = {}
    await fetchRemoteTables('https://example.com/t.json', undefined, async (_url, init) => {
      if (init?.signal !== undefined) seen.signal = init.signal
      return Response.json([])
    })
    expect(seen.signal).toBeInstanceOf(AbortSignal)
  })

  test('a fetch that never answers times out, even one that ignores the signal', async () => {
    const started = Date.now()
    const failed = fetchRemoteTables('https://example.com/t.json', undefined, never, 20)
    await expect(failed).rejects.toThrow(SchemaError)
    await expect(
      fetchRemoteTables('https://example.com/t.json', undefined, never, 20)
    ).rejects.toThrow(/Timed out after 20 ms/)
    expect(Date.now() - started).toBeLessThan(2000)
  })

  test('a body that never finishes times out too', async () => {
    const stalled = async (): Promise<Response> =>
      new Response(new ReadableStream({ start: () => {} }))
    await expect(
      fetchRemoteTables('https://example.com/t.json', undefined, stalled, 20)
    ).rejects.toThrow(/Timed out/)
  })

  test('a fetch that throws at once leaves no rejection unhandled when the timer fires', async () => {
    const unhandled: unknown[] = []
    const record = (reason: unknown): void => {
      unhandled.push(reason)
    }
    process.on('unhandledRejection', record)
    const throwing = (): Promise<Response> => {
      throw new TypeError('bad url')
    }
    await expect(
      fetchRemoteTables('https://example.com/t.json', undefined, throwing, 10)
    ).rejects.toThrow('bad url')
    await Bun.sleep(40)
    process.off('unhandledRejection', record)
    expect(unhandled).toEqual([])
  })

  test('an error status is a SchemaError', async () => {
    await expect(
      fetchRemoteTables(
        'https://example.com/t.json',
        undefined,
        async () => new Response('', { status: 503 })
      )
    ).rejects.toThrow(/503/)
  })
})
