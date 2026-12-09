import { beforeEach, describe, expect, test } from 'bun:test'
import { clearGameTables, salvageUnionTables, TABLES_TTL_MS } from '../src/tools/gameTables'

const LIST = [{ name: 'Morale', table: { '1-20': { label: 'Hold' } } }]

function counting(): {
  readonly calls: string[]
  readonly fetchTables: (url: string) => Promise<Response>
} {
  const calls: string[] = []
  return {
    calls,
    fetchTables: (url: string) => {
      calls.push(url)
      return Promise.resolve(Response.json(LIST))
    }
  }
}

describe('salvageUnionTables', () => {
  beforeEach(() => clearGameTables())

  test('fetches once and reuses the list within the hour', async () => {
    const { calls, fetchTables } = counting()
    await salvageUnionTables(fetchTables, 0)
    const again = await salvageUnionTables(fetchTables, TABLES_TTL_MS - 1)
    expect(again).toEqual(LIST)
    expect(calls).toHaveLength(1)
  })

  test('fetches again after the hour', async () => {
    const { calls, fetchTables } = counting()
    await salvageUnionTables(fetchTables, 0)
    await salvageUnionTables(fetchTables, TABLES_TTL_MS)
    expect(calls).toHaveLength(2)
  })

  test('forgets a failed fetch so the next roll retries', async () => {
    const failing = (): Promise<Response> => Promise.resolve(new Response('', { status: 502 }))
    await expect(salvageUnionTables(failing, 0)).rejects.toThrow('502')
    const { calls, fetchTables } = counting()
    expect(await salvageUnionTables(fetchTables, 1)).toEqual(LIST)
    expect(calls).toHaveLength(1)
  })
})
