#!/usr/bin/env bun

/**
 * Live Smoke Check
 *
 * Usage: bun scripts/smoke-live.ts
 *
 * Asks each public service to do its job once, where the deploy's health checks
 * only see that a page answers: the API rolls and refuses bad notation, the MCP
 * server lists its tools, the bot refuses an unsigned interaction, the spec's
 * old address redirects, and the game schema loads. smoke-live.yml runs it after
 * each deploy and on a schedule. It needs no credentials and changes nothing.
 *
 * Exit codes: 0: every check passed; 1: at least one failed three times.
 */

const ATTEMPTS = 3
const RETRY_DELAY_MS = 10_000
const TIMEOUT_MS = 20_000

const API = 'https://api.randsum.dev'
const SPEC = 'https://notation.randsum.dev/'
const SCHEMA = 'https://randsum.dev/schemas/v1/randsum.json'
const MCP_TOOLS = ['roll', 'validate', 'roll_game'] as const

interface Check {
  readonly name: string
  /** Throws, with a reason, when the service does not do its job. */
  readonly run: () => Promise<void>
}

function assert(condition: boolean, reason: string): asserts condition {
  if (!condition) throw new Error(reason)
}

const request = (url: string, init: RequestInit = {}): Promise<Response> =>
  fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS), ...init })

const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined

const checks: readonly Check[] = [
  {
    name: 'API rolls 4d6L',
    run: async () => {
      const response = await request(`${API}/v1/roll?notation=4d6L`)
      assert(response.status === 200, `status ${response.status}`)
      const total = field(await response.json(), 'total')
      assert(
        typeof total === 'number' && total >= 3 && total <= 18,
        `total was ${JSON.stringify(total)}, outside 3 to 18`
      )
    }
  },
  {
    name: 'API refuses bad notation with a 400',
    run: async () => {
      const response = await request(`${API}/v1/roll?notation=nope`)
      assert(response.status === 400, `status ${response.status}`)
    }
  },
  {
    name: 'MCP server lists its tools',
    run: async () => {
      const response = await request(`${API}/mcp`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream'
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
      })
      assert(response.status === 200, `status ${response.status}`)
      const tools = field(field(await response.json(), 'result'), 'tools')
      const names = Array.isArray(tools) ? tools.map(tool => field(tool, 'name')) : []
      const missing = MCP_TOOLS.filter(name => !names.includes(name))
      assert(missing.length === 0, `missing ${missing.join(', ')}`)
    }
  },
  {
    name: 'Discord bot refuses an unsigned interaction with a 401',
    run: async () => {
      const response = await request('https://bot.randsum.dev/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{"type":1}'
      })
      assert(response.status === 401, `status ${response.status}`)
    }
  },
  {
    name: 'randsum.dev/spec/ redirects to the spec, which answers',
    run: async () => {
      const response = await request('https://randsum.dev/spec/')
      const location = response.headers.get('location')
      assert(
        response.status === 301 && location === SPEC,
        `status ${response.status}, location ${location}`
      )
      const spec = await request(SPEC)
      assert(spec.status === 200, `${SPEC} answered ${spec.status}`)
    }
  },
  {
    name: 'The game schema loads as JSON from its $id',
    run: async () => {
      const response = await request(SCHEMA)
      assert(response.status === 200, `status ${response.status}`)
      const type = response.headers.get('content-type') ?? ''
      assert(type.startsWith('application/json'), `content-type ${type}`)
      assert(field(await response.json(), '$id') === SCHEMA, 'its $id is not its address')
    }
  },
  {
    name: 'The Roller app answers',
    run: async () => {
      const response = await request('https://app.randsum.dev/')
      assert(response.status === 200, `status ${response.status}`)
    }
  }
]

/** The reason the check failed on its last attempt, or undefined once it passes. */
async function attempt(check: Check, left: number): Promise<string | undefined> {
  try {
    await check.run()
    return undefined
  } catch (error) {
    if (left <= 1) return error instanceof Error ? error.message : String(error)
    await Bun.sleep(RETRY_DELAY_MS)
    return attempt(check, left - 1)
  }
}

const results = await Promise.all(
  checks.map(async check => ({ name: check.name, failure: await attempt(check, ATTEMPTS) }))
)

for (const { name, failure } of results) {
  console.log(failure === undefined ? `ok    ${name}` : `FAIL  ${name}: ${failure}`)
}

process.exit(results.some(result => result.failure !== undefined) ? 1 : 0)
