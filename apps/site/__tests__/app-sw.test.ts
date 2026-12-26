// The app's service worker: each build caches into its own cache, and
// activating a new build's worker keeps the build before it (whose tabs may
// still be open) and deletes the older ones.
import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const site = join(import.meta.dir, '..')
const source = readFileSync(join(site, 'app-public', 'sw.js'), 'utf8')

/** Runs the worker's activate handler against caches named `names`; returns those left. */
async function activate(workerSource: string, names: readonly string[]): Promise<string[]> {
  const caches = new Set(names)
  const handlers = new Map<string, (event: unknown) => void>()
  const self = {
    location: { origin: 'https://app.randsum.dev' },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers.set(type, handler)
    },
    clients: { claim: () => Promise.resolve() }
  }
  const cacheStorage = {
    keys: () => Promise.resolve([...caches]),
    delete: (name: string) => Promise.resolve(caches.delete(name))
  }
  new Function('self', 'caches', 'fetch', workerSource)(self, cacheStorage, fetch)
  const pending: Promise<unknown>[] = []
  handlers.get('activate')?.({ waitUntil: (p: Promise<unknown>) => pending.push(p) })
  await Promise.all(pending)
  return [...caches].sort()
}

/**
 * Runs the worker's fetch handler offline for `path`, against caches made in
 * the order given, each holding its own copy of `path`; returns whose copy it answered.
 */
async function offline(path: string, names: readonly string[], mode = 'no-cors'): Promise<string> {
  const handlers = new Map<string, (event: unknown) => void>()
  const self = {
    location: { origin: 'https://app.randsum.dev' },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers.set(type, handler)
    }
  }
  const store = new Map(names.map(name => [name, new Map([[path, name]])]))
  const matchIn = (name: string, request: string | { url: string }): string | undefined =>
    store.get(name)?.get(typeof request === 'string' ? request : new URL(request.url).pathname)
  const cacheStorage = {
    open: (name: string) =>
      Promise.resolve({ match: (request: string | { url: string }) => matchIn(name, request) }),
    match: (request: string | { url: string }) =>
      Promise.resolve(names.map(name => matchIn(name, request)).find(hit => hit !== undefined))
  }
  const fetchOffline = (): Promise<never> => Promise.reject(new TypeError('offline'))
  new Function('self', 'caches', 'fetch', source)(self, cacheStorage, fetchOffline)
  const answered: Promise<unknown>[] = []
  handlers.get('fetch')?.({
    request: { method: 'GET', mode, url: `https://app.randsum.dev${path}` },
    respondWith: (p: Promise<unknown>) => answered.push(p)
  })
  return String(await answered[0])
}

describe('app service worker', () => {
  test('activating keeps its own cache and the previous build, and deletes older builds', async () => {
    const left = await activate(source, [
      'randsum-app-v2',
      'other-cache',
      'randsum-app-0123456789ab',
      'randsum-app-dev'
    ])
    expect(left).toEqual(['other-cache', 'randsum-app-0123456789ab', 'randsum-app-dev'])
  })

  test("offline, this build's copy answers before the previous build's", async () => {
    const caches = ['randsum-app-0123456789ab', 'randsum-app-dev']
    expect(await offline('/', caches, 'navigate')).toBe('randsum-app-dev')
    expect(await offline('/icon.svg', caches)).toBe('randsum-app-dev')
    expect(await offline('/_astro/old.js', ['randsum-app-0123456789ab'])).toBe(
      'randsum-app-0123456789ab'
    )
  })

  test('activating with only its own cache deletes nothing', async () => {
    expect(await activate(source, ['randsum-app-dev'])).toEqual(['randsum-app-dev'])
  })

  const built = join(site, 'dist-app', 'sw.js')
  test.skipIf(!existsSync(built))('the build names the cache after itself', async () => {
    const worker = readFileSync(built, 'utf8')
    const name = worker.match(/const CACHE = '(randsum-app-[0-9a-f]{12})'/)?.[1]
    expect(name).toBeDefined()
    const left = await activate(worker, ['randsum-app-v2', 'randsum-app-dev', `${name}`])
    expect(left).toEqual([`${name}`, 'randsum-app-dev'].sort())
  })
})
