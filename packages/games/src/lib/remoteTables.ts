import { SchemaError } from './errors'

/**
 * One entry of a game's published table list, as its owner serves it (Salvage
 * Union's is https://salvageunion.io/schema/roll-tables.json). The game owns
 * the data: RANDSUM ships none of it and reads only the fields a spec names.
 */
export type RemoteTable = Readonly<Record<string, unknown>>

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function traverse(json: unknown, dataPath: string | undefined): unknown {
  if (dataPath === undefined) return json
  return dataPath
    .split('.')
    .reduce((acc: unknown, part: string) => (isRecord(acc) ? acc[part] : undefined), json)
}

/**
 * How `fetchRemoteTables` reads a URL: `fetch`, or the caller's cache or proxy.
 * It is passed an abort signal that fires when the fetch takes too long.
 */
export type TablesFetch = (
  url: string,
  init?: { readonly signal?: AbortSignal }
) => Promise<Response>

/** How long a table fetch may take, body included, before it fails. */
export const TABLES_TIMEOUT_MS = 5000

/**
 * Fetch a table list from its owner's URL, traversed by `dataPath` when the
 * list sits inside a larger document. Pass `fetchImpl` to add caching or to
 * read a copy the caller already has. A fetch that takes longer than
 * `timeoutMs` (the response and its body together) fails with a `SchemaError`,
 * even when `fetchImpl` ignores the abort signal.
 */
export async function fetchRemoteTables(
  url: string,
  dataPath?: string,
  fetchImpl: TablesFetch = fetch,
  timeoutMs: number = TABLES_TIMEOUT_MS
): Promise<readonly RemoteTable[]> {
  const signal = AbortSignal.timeout(timeoutMs)
  const timedOut = new Promise<never>((_, reject) => {
    signal.addEventListener(
      'abort',
      () => {
        reject(
          new SchemaError(
            `Timed out after ${String(timeoutMs)} ms fetching table data from ${url}`,
            'EXTERNAL_REF_FAILED'
          )
        )
      },
      { once: true }
    )
  })
  // Handled here too, so a fetchImpl that throws before the race leaves no
  // rejection unhandled when the timer fires
  timedOut.catch(() => undefined)
  const response = await Promise.race([fetchImpl(url, { signal }), timedOut])
  if (!response.ok) {
    throw new SchemaError(
      `Failed to fetch table data from ${url}: ${String(response.status)}`,
      'EXTERNAL_REF_FAILED'
    )
  }
  const data = traverse(await Promise.race([response.json(), timedOut]), dataPath)
  if (!Array.isArray(data)) {
    throw new SchemaError(`Table data from ${url} is not a list`, 'EXTERNAL_REF_FAILED')
  }
  return data.filter(isRecord)
}

/** The names of the tables in a list, in the list's order. */
export function tableNames(tables: readonly RemoteTable[], field = 'name'): string[] {
  return tables.flatMap(t => {
    const name = t[field]
    return typeof name === 'string' ? [name] : []
  })
}

/**
 * The entry whose `field` equals `value`, with its `tableField` read as the
 * rows `lookupByRange` takes. Undefined when no entry matches or the match has
 * no rows.
 */
export function findRemoteTable(
  tables: readonly RemoteTable[] | undefined,
  field: string,
  value: unknown,
  tableField: string
): { readonly entry: RemoteTable; readonly rows: Readonly<Record<string, unknown>> } | undefined {
  if (!Array.isArray(tables)) return undefined
  const entry = tables.find(t => isRecord(t) && t[field] === value)
  if (entry === undefined) return undefined
  const rows = entry[tableField]
  return isRecord(rows) ? { entry, rows } : undefined
}

/** A dotted path inside a found entry, as a record (empty when it is not one). */
export function tablePath(entry: RemoteTable, path: string): Readonly<Record<string, unknown>> {
  const value = traverse(entry, path)
  return isRecord(value) ? value : {}
}

/** A dotted path inside a found entry, as text (empty when it is not text). */
export function tableText(entry: RemoteTable, path: string): string {
  const value = traverse(entry, path)
  return typeof value === 'string' ? value : ''
}
