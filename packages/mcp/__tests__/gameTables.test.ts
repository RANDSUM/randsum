import { beforeEach, describe, expect, test } from 'bun:test'
import {
  clearGameTables,
  matchTableName,
  salvageUnionTables,
  TABLES_TTL_MS
} from '../src/tools/gameTables'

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

  test('a fetch that never answers times out and is forgotten', async () => {
    const hanging = (): Promise<Response> => new Promise<Response>(() => {})
    const { setTimeout: wait } = await import('node:timers/promises')
    const pending = salvageUnionTables(hanging, 0)
    const outcome = await Promise.race([
      pending.then(
        () => 'answered',
        (error: unknown) => (error instanceof Error ? error.message : String(error))
      ),
      wait(15_000, 'still waiting')
    ])
    expect(outcome).toMatch(/Timed out/)
    const { calls, fetchTables } = counting()
    expect(await salvageUnionTables(fetchTables, 1)).toEqual(LIST)
    expect(calls).toHaveLength(1)
  }, 20_000)
})

describe('matchTableName', () => {
  const tables = [
    { name: 'Core Mechanic' },
    { name: 'Reactor Overload' },
    { name: 'Critical Injury' }
  ]

  test('ignores capitals and outer spaces', () => {
    expect(matchTableName(tables, 'Core Mechanic')).toBe('Core Mechanic')
    expect(matchTableName(tables, ' core mechanic ')).toBe('Core Mechanic')
  })

  test('names the closest tables, or where the list is', () => {
    expect(() => matchTableName(tables, 'mechanic')).toThrow('Closest: "Core Mechanic".')
    expect(() => matchTableName(tables, 'nope')).toThrow('salvageunion.io/schema/roll-tables.json')
  })
})

test('a network failure reads as the table owner being unreachable', async () => {
  clearGameTables()
  const offline = (): Promise<Response> => Promise.reject(new TypeError('fetch failed'))
  await expect(salvageUnionTables(offline)).rejects.toMatchObject({ code: 'EXTERNAL_REF_FAILED' })
})
