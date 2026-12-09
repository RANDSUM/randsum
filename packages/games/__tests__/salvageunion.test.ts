import { describe, expect, test } from 'bun:test'
import { loadTables, roll, TABLES_URL, tableNames } from '@randsum/games/salvageunion'
import { SU_TABLES } from './suTables'

describe('roll', () => {
  test('rolls a d20 on the named table the caller passes', () => {
    const { result, total } = roll({ tableName: 'Core Mechanic', tables: SU_TABLES })
    expect(result.tableName).toBe('Core Mechanic')
    expect(result.roll).toBe(total)
    expect(total).toBeGreaterThanOrEqual(1)
    expect(total).toBeLessThanOrEqual(20)
    expect(Object.keys(result.table)).toContain('11-19')
  })

  test('reads the row by the total', () => {
    const { result } = roll({ tableName: 'NPC Action', tables: SU_TABLES }, { randomFn: () => 0 })
    expect(result.key).toBe('1-10')
    expect(result.label).toBe('Hesitate')
    expect(result.description).toBe('They wait.')
  })

  test('falls back to the key when a row has no label', () => {
    const { result } = roll({ tableName: 'Crawler Name', tables: SU_TABLES })
    expect(result.label).toBe('1-20')
    expect(result.description).toBe('Wanderer')
  })

  test('throws for a table the list does not have', () => {
    expect(() => roll({ tableName: 'Nonexistent', tables: SU_TABLES })).toThrow(
      'Invalid Salvage Union table name: "Nonexistent"'
    )
  })

  test('throws for an entry with no rows', () => {
    expect(() => roll({ tableName: 'Broken', tables: SU_TABLES })).toThrow('"Broken"')
  })

  test('throws when no tables are passed', () => {
    // @ts-expect-error: an untyped caller can leave the tables out
    expect(() => roll({ tableName: 'Core Mechanic' })).toThrow('"Core Mechanic"')
  })

  test('rejects a bare string', () => {
    // @ts-expect-error: an untyped caller can pass the old bare name
    expect(() => roll('Core Mechanic')).toThrow('takes an input object')
  })
})

describe('tables', () => {
  test('tableNames lists the names in order', () => {
    expect(tableNames(SU_TABLES)).toEqual(['Core Mechanic', 'NPC Action', 'Crawler Name', 'Broken'])
  })

  test('loadTables fetches TABLES_URL through the given fetch', async () => {
    const asked: string[] = []
    const fetchImpl = (url: string): Promise<Response> => {
      asked.push(url)
      return Promise.resolve(Response.json([...SU_TABLES, 'junk']))
    }
    const tables = await loadTables(fetchImpl)
    expect(asked).toEqual([TABLES_URL])
    expect(tableNames(tables)).toEqual(tableNames(SU_TABLES))
  })

  test('loadTables throws on a failed response', async () => {
    const fetchImpl = (): Promise<Response> => Promise.resolve(new Response('', { status: 503 }))
    await expect(loadTables(fetchImpl)).rejects.toThrow('503')
  })

  test('loadTables throws when the document is not a list', async () => {
    const fetchImpl = (): Promise<Response> => Promise.resolve(Response.json({ tables: [] }))
    await expect(loadTables(fetchImpl)).rejects.toThrow('not a list')
  })
})
