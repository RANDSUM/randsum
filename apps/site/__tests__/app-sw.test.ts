// The app's service worker, run against an in-memory Cache Storage: it caches
// the page's /_astro/ files and drops the ones an old build left behind.
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ORIGIN = 'https://app.randsum.dev'
const source = readFileSync(join(import.meta.dir, '..', 'app-public', 'sw.js'), 'utf8')

const pathOf = (request: Request | string): string =>
  new URL(typeof request === 'string' ? request : request.url, ORIGIN).pathname

class MemoryCache {
  readonly entries = new Map<string, Response>()
  match(request: Request | string): Promise<Response | undefined> {
    return Promise.resolve(this.entries.get(pathOf(request))?.clone())
  }
  put(request: Request | string, response: Response): Promise<void> {
    this.entries.set(pathOf(request), response)
    return Promise.resolve()
  }
  async addAll(
    urls: readonly string[],
    fetchFn: (url: string) => Promise<Response>
  ): Promise<void> {
    for (const url of urls) this.entries.set(pathOf(url), await fetchFn(url))
  }
  keys(): Promise<Request[]> {
    return Promise.resolve([...this.entries.keys()].map(path => new Request(`${ORIGIN}${path}`)))
  }
  delete(request: Request | string): Promise<boolean> {
    return Promise.resolve(this.entries.delete(pathOf(request)))
  }
}

const page = (...assets: string[]): string =>
  `<html>${assets.map(a => `<script src="${a}"></script>`).join('')}</html>`

function worker(served: { html: string }): {
  readonly cache: MemoryCache
  readonly fire: (type: string, event: Record<string, unknown>) => Promise<void>
} {
  const cache = new MemoryCache()
  const fetchFn = (input: Request | string): Promise<Response> =>
    Promise.resolve(new Response(pathOf(input) === '/' ? served.html : 'asset'))
  const caches = {
    open: () =>
      Promise.resolve({
        match: (r: Request | string) => cache.match(r),
        put: (r: Request | string, res: Response) => cache.put(r, res),
        addAll: (urls: readonly string[]) => cache.addAll(urls, fetchFn),
        keys: () => cache.keys(),
        delete: (r: Request | string) => cache.delete(r)
      }),
    match: (r: Request | string) => cache.match(r),
    keys: () => Promise.resolve(['randsum-app-v3']),
    delete: () => Promise.resolve(true)
  }
  const handlers = new Map<string, (event: unknown) => void>()
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers.set(type, handler)
    },
    skipWaiting: () => Promise.resolve(),
    clients: { claim: () => Promise.resolve() }
  }
  new Function('self', 'caches', 'fetch', source)(self, caches, fetchFn)
  const fire = async (type: string, event: Record<string, unknown>): Promise<void> => {
    const pending: Promise<unknown>[] = []
    handlers.get(type)?.({
      ...event,
      waitUntil: (p: Promise<unknown>) => pending.push(p),
      respondWith: (p: Promise<unknown>) => pending.push(p)
    })
    // A handler may add more work while earlier work runs
    const done = { count: 0 }
    while (done.count < pending.length) {
      await pending[done.count]
      done.count += 1
    }
  }
  return { cache, fire }
}

describe('app service worker', () => {
  test('install caches the page and the /_astro/ files it names', async () => {
    const { cache, fire } = worker({ html: page('/_astro/a.1.js', '/_astro/b.1.css') })
    await fire('install', {})
    expect([...cache.entries.keys()]).toContain('/_astro/a.1.js')
    expect([...cache.entries.keys()]).toContain('/_astro/b.1.css')
  })

  test("a new build's page drops the old build's /_astro/ files", async () => {
    const served = { html: page('/_astro/a.1.js', '/_astro/b.1.css') }
    const { cache, fire } = worker(served)
    await fire('install', {})
    served.html = page('/_astro/a.2.js', '/_astro/b.1.css')
    // A navigation, as the browser hands it over (a Request here cannot be one)
    await fire('fetch', { request: { method: 'GET', url: `${ORIGIN}/`, mode: 'navigate' } })
    const astro = [...cache.entries.keys()].filter(key => key.startsWith('/_astro/')).sort()
    expect(astro).toEqual(['/_astro/a.2.js', '/_astro/b.1.css'])
  })
})
