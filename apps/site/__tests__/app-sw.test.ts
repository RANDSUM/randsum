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
