import { describe, expect, test } from 'bun:test'
import worker from '../src/index'
import type { Env } from '../src/index'

const BASE = 'https://api.randsum.dev'

function call(path: string, init: RequestInit = {}, env: Env = {}): Promise<Response> {
  return worker.fetch(new Request(`${BASE}${path}`, init), env)
}

function mcp(body: unknown): Promise<Response> {
  return call('/mcp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream'
    },
    body: JSON.stringify(body)
  })
}

describe('worker', () => {
  test('the root redirects to /v1', async () => {
    const response = await call('/')
    expect(response.status).toBe(302)
    expect(response.headers.get('Location')).toBe(`${BASE}/v1`)
  })

  test('favicons redirect to the RANDSUM mark on randsum.dev', async () => {
    for (const path of ['/favicon.ico', '/favicon.svg']) {
      const response = await call(path)
      expect(response.status).toBe(301)
      expect(response.headers.get('Location')).toBe(`https://randsum.dev${path}`)
    }
  })

  test('every response is CORS-enabled and rolls are never cached', async () => {
    const response = await call('/v1/roll?notation=1d20')
    expect(response.status).toBe(200)
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*')
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toMatchObject({ notation: '1d20' })
  })

  test('answers a preflight without touching a route', async () => {
    const response = await call('/mcp', { method: 'OPTIONS' })
    expect(response.status).toBe(204)
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Mcp-Protocol-Version')
  })

  test('reads a JSON body on POST', async () => {
    const response = await call('/v1/games/blades/roll', {
      method: 'POST',
      body: JSON.stringify({ rating: 2 })
    })
    expect(await response.json()).toMatchObject({ game: 'blades' })
  })

  test('refuses bodies that are not JSON objects, or are too large', async () => {
    const notJson = await call('/v1/roll', { method: 'POST', body: 'notation=4d6' })
    expect(notJson.status).toBe(400)
    const array = await call('/v1/roll', { method: 'POST', body: '["4d6"]' })
    expect(array.status).toBe(400)
    const huge = await call('/v1/roll', { method: 'POST', body: 'x'.repeat(5000) })
    expect(huge.status).toBe(413)
  })

  test('counts a body in bytes, not characters', async () => {
    // 1500 three-byte characters: 1500 UTF-16 units, but 4500 bytes
    const wide = JSON.stringify({ notation: '2d6', note: '€'.repeat(1500) })
    expect(wide.length).toBeLessThan(4096)
    const response = await call('/v1/roll', { method: 'POST', body: wide })
    expect(response.status).toBe(413)
  })

  test('refuses a declared Content-Length over the cap before reading', async () => {
    const response = await call('/v1/roll', {
      method: 'POST',
      headers: { 'Content-Length': '999999' },
      body: '{"notation":"1d6"}'
    })
    expect(response.status).toBe(413)
  })

  test('a body with no Content-Length is read only up to the cap', async () => {
    const chunk = new TextEncoder().encode('x'.repeat(1024))
    const pulled = { chunks: 0 }
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled.chunks += 1
        controller.enqueue(chunk)
      }
    })
    const response = await call('/v1/roll', { method: 'POST', body, duplex: 'half' } as RequestInit)
    expect(response.status).toBe(413)
    expect(pulled.chunks).toBeLessThan(10)
  })

  test('a bare % in a query says to percent-encode it as %25', async () => {
    const bare = await call('/v1/roll?notation=d%')
    expect(bare.status).toBe(400)
    expect(((await bare.json()) as { error: string }).error).toContain('%25')
    const encoded = await call('/v1/roll?notation=d%25')
    expect(encoded.status).toBe(200)
  })

  test('word dice have no total', async () => {
    const response = await call('/v1/roll?notation=2d%7Ba%2Cb%7D')
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ total: null })
  })

  test('paths outside /v1 and /mcp are JSON 404s', async () => {
    const response = await call('/v2/roll')
    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ see: `${BASE}/v1` })
  })

  test('a limited client gets a 429 with Retry-After', async () => {
    const keys: string[] = []
    const env: Env = {
      RATE_LIMITER: {
        limit: ({ key }) => {
          keys.push(key)
          return Promise.resolve({ success: false })
        }
      }
    }
    const response = await call('/v1', { headers: { 'CF-Connecting-IP': '203.0.113.9' } }, env)
    expect(response.status).toBe(429)
    expect(response.headers.get('Retry-After')).toBe('60')
    expect(keys).toEqual(['203.0.113.9'])
  })
})

describe('/mcp', () => {
  test('initializes without a session', async () => {
    const response = await mcp({
      jsonrpc: '2.0',
      id: 0,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'test', version: '0.0.0' }
      }
    })
    expect(response.status).toBe(200)
    expect(response.headers.get('Mcp-Session-Id')).toBeNull()
    expect(await response.json()).toMatchObject({
      result: { serverInfo: { name: '@randsum/mcp' } }
    })
  })

  test('lists and calls the same tools as the stdio server', async () => {
    const list = await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
    const { result } = (await list.json()) as {
      readonly result: { readonly tools: readonly { readonly name: string }[] }
    }
    expect(result.tools.map(tool => tool.name).sort()).toEqual(['roll', 'roll_game', 'validate'])

    const rolled = await mcp({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'roll', arguments: { notation: '3d6', seed: 7 } }
    })
    expect(await rolled.json()).toMatchObject({
      result: { structuredContent: { notation: '3d6' } }
    })
  })

  test('a body over 16 KB is refused unread', async () => {
    const big = await mcp({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'roll', arguments: { notation: '1d6', padding: 'x'.repeat(17 * 1024) } }
    })
    expect(big.status).toBe(413)
  })

  test('GET is refused: there is no stream to open', async () => {
    const response = await call('/mcp')
    expect(response.status).toBe(405)
    expect(response.headers.get('Allow')).toBe('POST')
  })

  test('ill-formed UTF-8 is rejected, never repaired (RDN Section 8)', async () => {
    const query = await call('/v1/roll?notation=2d6%5B%FF%5D')
    expect(query.status).toBe(400)
    const bytes = new Uint8Array([
      ...new TextEncoder().encode('{"notation":"2d6['),
      0xff,
      ...new TextEncoder().encode(']"}')
    ])
    const post = await call('/v1/roll', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bytes
    })
    expect(post.status).toBe(400)
    const tool = await call('/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream'
      },
      body: bytes
    })
    expect(tool.status).toBe(400)
    expect((await call('/v1/roll?notation=2d6%5B%C3%A9%5D')).status).toBe(200)
  })
})
