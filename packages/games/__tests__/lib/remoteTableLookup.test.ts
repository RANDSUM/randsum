import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { generateCode } from '../../src/lib/codegen'
import { validateSpec } from '../../src/lib'

const MOCK_REMOTE_DATA = [
  { name: 'CoreTable', table: { '1-5': { label: 'Failure' }, '6-10': { label: 'Success' } } }
]

function makeFetchMock(data: unknown = MOCK_REMOTE_DATA): typeof fetch {
  return Object.assign(
    (..._args: Parameters<typeof fetch>): Promise<Response> =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve(data)
      } as Response),
    { preconnect: (..._args: Parameters<typeof fetch.preconnect>) => undefined }
  ) satisfies typeof fetch
}

function mockFetch(data: unknown = MOCK_REMOTE_DATA): ReturnType<typeof spyOn> {
  return spyOn(globalThis, 'fetch').mockImplementation(makeFetchMock(data))
}

const RTL_SPEC = {
  $schema: 'https://randsum.dev/schemas/v1/randsum.json',
  name: 'Remote Lookup Test',
  shortcode: 'test-rtl',
  game_url: 'https://example.com',
  roll: {
    inputs: { tableName: { type: 'string' as const } },
    dice: { pool: { sides: 20 }, quantity: 1 },
    resolve: {
      remoteTableLookup: {
        url: 'https://example.com/tables.json',
        find: {
          field: 'name',
          input: 'tableName'
        },
        tableField: 'table',
        resultMapping: {
          key: { $lookupResult: 'key' },
          tableName: { $input: 'tableName' },
          roll: { expr: 'total' as const }
        }
      }
    }
  }
}

describe('remoteTableLookup schema validation', () => {
  test('spec with remoteTableLookup resolve is valid', () => {
    const result = validateSpec(RTL_SPEC)
    expect(result.valid).toBe(true)
  })

  test('remoteTableLookup missing required fields is invalid', () => {
    const result = validateSpec({
      ...RTL_SPEC,
      roll: {
        ...RTL_SPEC.roll,
        resolve: {
          remoteTableLookup: {
            url: 'https://example.com/tables.json'
            // missing find, tableField, resultMapping
          }
        }
      }
    })
    expect(result.valid).toBe(false)
  })
})

describe('remoteTableLookup codegen', () => {
  const fetchSpyRef: { current: { mockRestore: () => void } | null } = { current: null }

  beforeEach(() => {
    fetchSpyRef.current = mockFetch()
  })

  afterEach(() => {
    fetchSpyRef.current?.mockRestore()
  })

  test('ships no table data and makes no request', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).not.toContain('REMOTE_DATA')
    expect(code).not.toContain('CoreTable')
    expect(fetchSpyRef.current).not.toBeNull()
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  test('exports the URL and a loader for it', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).toContain('export const TABLES_URL = "https://example.com/tables.json"')
    expect(code).toContain('export function loadTables(fetchImpl?: TablesFetch)')
    expect(code).toContain('fetchRemoteTables(TABLES_URL, undefined, fetchImpl)')
  })

  test('takes the tables in the input object', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).toContain(
      'input: { tableName: string } & { readonly tables: readonly RemoteTable[] }'
    )
  })

  test('imports lookupByRange from shared module and roller', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).toContain('lookupByRange')
    expect(code).toContain("import { gameRoll } from './lib/rollOptions'")
    expect(code).toContain("from './lib/lookupByRange'")
  })

  test('emits find call on the caller tables', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).toContain(
      'const found = findRemoteTable(input.tables, "name", input.tableName, "table")'
    )
  })

  test('emits null check for found table', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).toContain('if (!found) throw new SchemaError(')
  })

  test('emits lookupByRange call with tableField and total', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).toContain('lookupByRange(found.rows, total)')
  })

  test('emits prefixed RollResult interface for resultMapping', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).toContain('export interface TestRtlRollResult {')
    expect(code).not.toContain('export type RollResult = TestRtlRollResult')
  })

  test('emits resultMapping fields', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).toContain('key: lookupResult.key')
    expect(code).toContain('tableName: input.tableName')
    expect(code).toContain('roll: total')
  })

  test('re-exports tableNames and the table types', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).toContain('export { tableNames }')
    expect(code).toContain('export type { RemoteTable, TablesFetch }')
  })

  test('emits default error message when errorMessage not specified', async () => {
    const code = await generateCode(RTL_SPEC)
    expect(code).toContain('if (!found) throw new SchemaError(`No table found:')
  })
})

// --- errorMessage ---

const ERROR_MSG_SPEC = {
  $schema: 'https://randsum.dev/schemas/v1/randsum.json',
  name: 'Error Message Test',
  shortcode: 'test-errmsg',
  game_url: 'https://example.com',
  roll: {
    inputs: { tableName: { type: 'string' as const } },
    dice: { pool: { sides: 20 }, quantity: 1 },
    resolve: {
      remoteTableLookup: {
        url: 'https://example.com/tables.json',
        find: {
          field: 'name',
          input: 'tableName',
          errorMessage: 'Invalid table name: "${value}"'
        },
        tableField: 'data',
        resultMapping: {
          key: { $lookupResult: 'key' },
          roll: { expr: 'total' as const }
        }
      }
    }
  }
}

describe('remoteTableLookup errorMessage', () => {
  const fetchSpyRef: { current: { mockRestore: () => void } | null } = { current: null }

  beforeEach(() => {
    fetchSpyRef.current = mockFetch()
  })

  afterEach(() => {
    fetchSpyRef.current?.mockRestore()
  })

  test('spec with errorMessage is valid', () => {
    const result = validateSpec(ERROR_MSG_SPEC)
    expect(result.valid).toBe(true)
  })

  test('codegen emits custom error message template', async () => {
    const code = await generateCode(ERROR_MSG_SPEC)
    expect(code).toContain('if (!found) throw new SchemaError(`Invalid table name: "')
    expect(code).toContain('${input.tableName}')
  })
})

// --- resultMapping with fallback ---

const FALLBACK_SPEC = {
  $schema: 'https://randsum.dev/schemas/v1/randsum.json',
  name: 'Fallback Test',
  shortcode: 'test-fallback',
  game_url: 'https://example.com',
  roll: {
    inputs: { tableName: { type: 'string' as const } },
    dice: { pool: { sides: 20 }, quantity: 1 },
    resolve: {
      remoteTableLookup: {
        url: 'https://example.com/tables.json',
        find: {
          field: 'name',
          input: 'tableName'
        },
        tableField: 'table',
        resultMapping: {
          label: {
            $lookupResult: 'result.label',
            fallback: { $lookupResult: 'key' }
          },
          desc: {
            $lookupResult: 'result.value',
            fallback: { $foundTable: 'name' }
          },
          roll: { expr: 'total' as const }
        }
      }
    }
  }
}

describe('remoteTableLookup $lookupResult fallback', () => {
  const fetchSpyRef: { current: { mockRestore: () => void } | null } = { current: null }

  beforeEach(() => {
    fetchSpyRef.current = mockFetch()
  })

  afterEach(() => {
    fetchSpyRef.current?.mockRestore()
  })

  test('spec with fallback is valid', () => {
    const result = validateSpec(FALLBACK_SPEC)
    expect(result.valid).toBe(true)
  })

  test('codegen emits ?? for $lookupResult fallback', async () => {
    const code = await generateCode(FALLBACK_SPEC)
    expect(code).toContain('label: lookupResult.result.label ?? lookupResult.key')
  })

  test('codegen emits ?? with $foundTable fallback', async () => {
    const code = await generateCode(FALLBACK_SPEC)
    expect(code).toContain('desc: lookupResult.result.value ?? tableText(foundTable, "name")')
  })

  test('non-fallback fields are unaffected', async () => {
    const code = await generateCode(FALLBACK_SPEC)
    expect(code).toContain('roll: total')
  })
})
