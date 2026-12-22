import { loadTables, SchemaError } from '@randsum/games/salvageunion'
import type { RemoteTable, TablesFetch } from '@randsum/games/salvageunion'

/** How long a fetched table list is reused before it is fetched again. */
export const TABLES_TTL_MS: number = 60 * 60 * 1000

interface Cached {
  readonly at: number
  readonly tables: Promise<readonly RemoteTable[]>
}

const cache: { current: Cached | undefined } = { current: undefined }

/**
 * Salvage Union's tables, as salvageunion.io publishes them. RANDSUM keeps no
 * copy: the list is fetched on first use and reused for an hour; a failed fetch
 * is forgotten so the next roll tries again.
 */
export function salvageUnionTables(
  fetchImpl?: TablesFetch,
  now: number = Date.now()
): Promise<readonly RemoteTable[]> {
  const cached = cache.current
  if (cached !== undefined && now - cached.at < TABLES_TTL_MS) return cached.tables
  const tables = loadTables(fetchImpl).catch((error: unknown) => {
    if (cache.current?.tables === tables) cache.current = undefined
    if (error instanceof SchemaError) throw error
    // A network failure or a body that is not JSON: the owner's site, not the caller.
    const reason = error instanceof Error ? error.message : String(error)
    throw new SchemaError(
      `Could not read Salvage Union's tables from salvageunion.io: ${reason}`,
      'EXTERNAL_REF_FAILED'
    )
  })
  cache.current = { at: now, tables }
  return tables
}

/** Most table names an error suggests. */
const MAX_SUGGESTIONS = 5

const words = (name: string): readonly string[] => name.toLowerCase().match(/[a-z0-9]+/g) ?? []

/**
 * The published name `asked` means, whatever its capitals. When there is none,
 * throws naming the tables that share the most words with it.
 */
export function matchTableName(tables: readonly RemoteTable[], asked: string): string {
  const names = tables.flatMap(({ name }) => (typeof name === 'string' ? [name] : []))
  const plain = asked.trim().toLowerCase()
  const match =
    names.find(name => name === asked) ?? names.find(name => name.toLowerCase() === plain)
  if (match !== undefined) return match

  const wanted = words(asked)
  const near = names
    .map(name => ({ name, shared: words(name).filter(word => wanted.includes(word)).length }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared)
    .slice(0, MAX_SUGGESTIONS)
    .map(({ name }) => `"${name}"`)
  const hint =
    near.length > 0
      ? `Closest: ${near.join(', ')}.`
      : 'The names are listed at https://salvageunion.io/schema/roll-tables.json.'
  throw new SchemaError(`No Salvage Union table named "${asked}". ${hint}`, 'NO_TABLE_MATCH')
}

/** Forget the cached list (tests). */
export function clearGameTables(): void {
  cache.current = undefined
}
