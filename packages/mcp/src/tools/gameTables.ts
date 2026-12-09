import { loadTables } from '@randsum/games/salvageunion'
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
    throw error
  })
  cache.current = { at: now, tables }
  return tables
}

/** Forget the cached list (tests). */
export function clearGameTables(): void {
  cache.current = undefined
}
