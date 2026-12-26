/**
 * Worker entry for api.randsum.dev.
 *
 * Two surfaces share the host:
 * - `/v1/*`, the REST API (`v1.ts`): dice notation, game rolls, random integers.
 * - `/mcp`, the remote MCP server over Streamable HTTP. This is the URL a
 *   Claude custom connector points at. It is the same server `@randsum/mcp`
 *   runs over stdio, imported from its `./remote` subpath, so the two cannot
 *   drift apart.
 *
 * Everything is public and keyless. The rate limiter, when bound, is the only
 * gate, keyed by client IP. `oauth.ts` answers OAuth discovery, registration
 * and token requests for clients that insist on signing in, but `/mcp` never
 * reads the token.
 */
import { faultRecord, handleMcpRequest } from '@randsum/mcp/remote'
import { handleOAuth, OAUTH_PATHS } from './oauth'
import { handleV1 } from './v1'

/** Cloudflare's Workers rate limiting binding (`RATE_LIMITER` in cloudflare.config.ts). */
interface RateLimiter {
  limit(options: { readonly key: string }): Promise<{ readonly success: boolean }>
}

export interface Env {
  readonly RATE_LIMITER?: RateLimiter
}

// A JSON body is a notation, a seed or a handful of game inputs. Anything
// bigger is not a request this API understands. In bytes, as sent.
const MAX_BODY_BYTES = 4096

// An MCP request is one JSON-RPC message: a tool call with a notation, or the
// handshake. 16 KB is far more than any of them needs.
const MAX_MCP_BODY_BYTES = 16 * 1024

const TOO_LARGE = 'Request body is too large.'

const CORS_HEADERS: Readonly<Record<string, string>> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Accept, Authorization, Mcp-Protocol-Version, Mcp-Session-Id, Mcp-Method, Mcp-Name',
  'Access-Control-Expose-Headers': 'Mcp-Protocol-Version, Mcp-Session-Id',
  'Access-Control-Max-Age': '86400'
}

function withCors(response: Response): Response {
  const headers = new Headers(response.headers)
  for (const [name, value] of Object.entries(CORS_HEADERS)) headers.set(name, value)
  headers.set('X-Content-Type-Options', 'nosniff')
  return new Response(response.body, { status: response.status, headers })
}

function json(body: unknown, status: number, cacheable = false): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      // Rolls and random draws must never be served twice from a cache.
      'Cache-Control': cacheable ? 'public, max-age=300' : 'no-store'
    }
  })
}

const ILL_FORMED = 'Input must be well-formed UTF-8.'
const BARE_PERCENT =
  'A "%" in a query string must be percent-encoded as %25: write ?notation=d%25 for d%, and ?notation=4d6%25%2B2 for 4d6%+2.'
const STRICT_UTF8 = new TextDecoder('utf-8', { fatal: true })

/**
 * The body's bytes, or `'too large'` once they pass `limit`. A declared
 * Content-Length over the limit is refused before anything is read; a body
 * without one is read only until it passes the limit.
 */
async function cappedBytes(request: Request, limit: number): Promise<Uint8Array | 'too large'> {
  const declared = Number(request.headers.get('Content-Length') ?? Number.NaN)
  if (Number.isFinite(declared) && declared > limit) return 'too large'
  if (request.body === null) return new Uint8Array(0)
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  const read = { bytes: 0 }
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    read.bytes += value.byteLength
    if (read.bytes > limit) {
      await reader.cancel()
      return 'too large'
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(read.bytes)
  chunks.reduce((offset, chunk) => {
    bytes.set(chunk, offset)
    return offset + chunk.byteLength
  }, 0)
  return bytes
}

/**
 * Bytes as UTF-8 text, or undefined when they are ill-formed. RDN rejects
 * ill-formed UTF-8 rather than repairing it (spec Section 8), and
 * `request.text()` would repair it with U+FFFD.
 */
function strictText(bytes: Uint8Array): string | undefined {
  try {
    return STRICT_UTF8.decode(bytes)
  } catch {
    return undefined
  }
}

/**
 * Why the query string cannot be read, or undefined when every parameter
 * decodes to well-formed UTF-8. `URLSearchParams` turns an ill-formed
 * percent-encoding into U+FFFD; `decodeURIComponent` throws. A `%` that starts
 * no escape (`?notation=d%`) is the usual cause: say how to send one.
 */
function queryProblem(url: URL): string | undefined {
  const parts = url.search.slice(1).split('&')
  try {
    for (const part of parts) decodeURIComponent(part.replaceAll('+', ' '))
    return undefined
  } catch {
    return parts.some(part => /%(?![0-9a-f]{2})/i.test(part)) ? BARE_PERCENT : ILL_FORMED
  }
}

/** Query parameters for a GET, or the top-level fields of a JSON POST body. */
async function readInput(
  request: Request,
  url: URL
): Promise<Readonly<Record<string, unknown>> | Response> {
  if (request.method !== 'POST') {
    const problem = queryProblem(url)
    if (problem !== undefined) return json({ error: problem }, 400)
    return Object.fromEntries(url.searchParams)
  }
  const bytes = await cappedBytes(request, MAX_BODY_BYTES)
  if (bytes === 'too large') return json({ error: TOO_LARGE }, 413)
  const raw = strictText(bytes)
  if (raw === undefined) return json({ error: ILL_FORMED }, 400)
  if (raw.trim() === '') return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Readonly<Record<string, unknown>>
    }
  } catch {
    // Falls through to the 400 below.
  }
  return json({ error: 'Request body must be a JSON object.' }, 400)
}

async function route(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const { pathname } = url

  if (pathname === '/mcp' || pathname === '/mcp/') {
    // Stateless: no session to resume over GET, nothing to end with DELETE.
    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } })
    }
    // Read here, at most MAX_MCP_BODY_BYTES of it, and checked, since the MCP
    // transport reads the body with `request.json()`, which reads any size and
    // repairs ill-formed UTF-8 instead of rejecting it.
    const bytes = await cappedBytes(request, MAX_MCP_BODY_BYTES)
    if (bytes === 'too large') return new Response(TOO_LARGE, { status: 413 })
    if (strictText(bytes) === undefined) return new Response(ILL_FORMED, { status: 400 })
    return handleMcpRequest(new Request(request, { body: bytes }))
  }

  if (OAUTH_PATHS.has(pathname)) return handleOAuth(request, url)

  if (pathname === '/') return Response.redirect(`${url.origin}/v1`, 302)

  // Clients that label a connector with its host's favicon get the RANDSUM
  // mark from randsum.dev instead of a stale or generic icon.
  if (pathname === '/favicon.ico' || pathname === '/favicon.svg') {
    return Response.redirect(`https://randsum.dev${pathname}`, 301)
  }

  if (pathname === '/v1' || pathname.startsWith('/v1/')) {
    const input = await readInput(request, url)
    if (input instanceof Response) return input
    const result = await handleV1({
      method: request.method,
      path: pathname,
      input,
      origin: url.origin
    })
    return json(result.body, result.status, result.cacheable === true)
  }

  return json(
    { error: `No route for ${request.method} ${pathname}.`, see: `${url.origin}/v1` },
    404
  )
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return withCors(new Response(null, { status: 204 }))

    if (env.RATE_LIMITER !== undefined) {
      const key = request.headers.get('CF-Connecting-IP') ?? 'anonymous'
      const { success } = await env.RATE_LIMITER.limit({ key })
      if (!success) {
        const limited = json({ error: 'Rate limit exceeded. Try again in a minute.' }, 429)
        limited.headers.set('Retry-After', '60')
        return withCors(limited)
      }
    }

    try {
      return withCors(await route(request))
    } catch (error) {
      console.error(faultRecord(error))
      return withCors(json({ error: 'Internal error.' }, 500))
    }
  }
}
