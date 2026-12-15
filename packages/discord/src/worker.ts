/**
 * A whole HTTP-interactions bot as a Worker's default export:
 *
 *   export default createWorker({ commands: [rollCommand, dhCommand] })
 *
 * Discord's Interactions Endpoint URL points at it. It verifies every request
 * against `env.DISCORD_PUBLIC_KEY`, answers Discord's ping, and dispatches the
 * rest. `GET /health` says whether the key is set. It holds no bot token: every
 * answer goes back in the HTTP response, or (a deferred command) through the
 * interaction's own webhook.
 *
 * The kit adds no routes of its own beyond that. A bot that serves other paths
 * (a relay, a Durable Object) passes `fallback`, which gets every request that
 * is not a POST to `interactionsPath`.
 */
import type { APIInteraction } from 'discord-api-types/v10'
import type { Command, DispatchOptions } from './dispatch'
import { commandMap, dispatchInteraction, fallbackErrorResponse } from './dispatch'
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifyDiscordRequest } from './verify'

export interface BotEnv {
  readonly DISCORD_PUBLIC_KEY: string
}

/** The slice of a Worker's `ExecutionContext` the kit uses. */
export interface WorkerContext {
  waitUntil(work: Promise<unknown>): void
}

export interface WorkerOptions<Env extends BotEnv = BotEnv>
  extends Omit<DispatchOptions, 'waitUntil'> {
  readonly commands: readonly Command[]
  /**
   * The path Discord posts interactions to. Unset, every POST is an
   * interaction; set, a POST elsewhere goes to `fallback`.
   */
  readonly interactionsPath?: string
  /** The bot's own requests: anything that is not an interaction or `GET /health`. */
  readonly fallback?: (
    request: Request,
    env: Env,
    ctx: WorkerContext | undefined
  ) => Response | Promise<Response>
}

export interface BotWorker<Env extends BotEnv = BotEnv> {
  fetch(request: Request, env: Env, ctx?: WorkerContext): Promise<Response>
}

function isInteraction(value: unknown): value is APIInteraction {
  return (
    typeof value === 'object' && value !== null && 'type' in value && typeof value.type === 'number'
  )
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } })
}

/** The bot's Worker: verify, parse, dispatch, and never answer with a 500. */
export function createWorker<Env extends BotEnv = BotEnv>(
  options: WorkerOptions<Env>
): BotWorker<Env> {
  const commands = commandMap(options.commands)
  return {
    async fetch(request: Request, env: Env, ctx?: WorkerContext): Promise<Response> {
      const { pathname } = new URL(request.url)
      if (request.method === 'GET' && pathname === '/health') {
        const ok = Boolean(env.DISCORD_PUBLIC_KEY)
        return Response.json({ ok }, { status: ok ? 200 : 503 })
      }
      const interaction =
        request.method === 'POST' &&
        (options.interactionsPath === undefined || pathname === options.interactionsPath)
      if (!interaction) {
        if (options.fallback !== undefined) return options.fallback(request, env, ctx)
        return new Response('Method not allowed', { status: 405 })
      }

      // Verify the exact bytes received: a re-serialised body need not match.
      const rawBody = await request.text()
      const verified = await verifyDiscordRequest({
        publicKey: env.DISCORD_PUBLIC_KEY,
        signature: request.headers.get(SIGNATURE_HEADER),
        timestamp: request.headers.get(TIMESTAMP_HEADER),
        rawBody
      })
      // Discord probes the URL with a bad signature when it is saved, and wants a 401.
      if (!verified) return new Response('Bad request signature', { status: 401 })

      const payload = ((): unknown => {
        try {
          return JSON.parse(rawBody)
        } catch {
          return undefined
        }
      })()
      if (!isInteraction(payload)) return new Response('Malformed payload', { status: 400 })

      // An error reply is itself built with validating builders, so a throw
      // while building it must still become an answer, not a 500 Discord retries.
      const dispatch: DispatchOptions = {
        ...options,
        ...(ctx === undefined ? {} : { waitUntil: work => ctx.waitUntil(work) })
      }
      const response = await (async (): Promise<unknown> => {
        try {
          return await dispatchInteraction(payload, commands, dispatch)
        } catch (error) {
          options.onError?.(error, undefined)
          return fallbackErrorResponse(options)
        }
      })()
      if (response === undefined) {
        return new Response('Unsupported interaction type', { status: 400 })
      }
      return json(response)
    }
  }
}
