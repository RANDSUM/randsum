/**
 * A whole HTTP-interactions bot as a Worker's default export:
 *
 *   export default createWorker({ commands: [rollCommand, dhCommand] })
 *
 * Discord's Interactions Endpoint URL points at it. It verifies every request
 * against `env.DISCORD_PUBLIC_KEY`, answers Discord's ping, and dispatches the
 * rest. `GET /health` says whether the key is set. It holds no bot token: every
 * answer goes back in the HTTP response.
 */
import type { APIInteraction } from 'discord-api-types/v10'
import type { Command, DispatchOptions } from './dispatch'
import { commandMap, dispatchInteraction, fallbackErrorResponse } from './dispatch'
import { verifyDiscordRequest } from './verify'

export interface BotEnv {
  readonly DISCORD_PUBLIC_KEY: string
}

export interface WorkerOptions extends DispatchOptions {
  readonly commands: readonly Command[]
}

export interface BotWorker {
  fetch(request: Request, env: BotEnv): Promise<Response>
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
export function createWorker(options: WorkerOptions): BotWorker {
  const commands = commandMap(options.commands)
  return {
    async fetch(request: Request, env: BotEnv): Promise<Response> {
      if (request.method === 'GET' && new URL(request.url).pathname === '/health') {
        const ok = Boolean(env.DISCORD_PUBLIC_KEY)
        return Response.json({ ok }, { status: ok ? 200 : 503 })
      }
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })

      // Verify the exact bytes received: a re-serialised body need not match.
      const rawBody = await request.text()
      const verified = await verifyDiscordRequest({
        publicKey: env.DISCORD_PUBLIC_KEY,
        signature: request.headers.get('x-signature-ed25519'),
        timestamp: request.headers.get('x-signature-timestamp'),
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
      const response = ((): unknown => {
        try {
          return dispatchInteraction(payload, commands, options)
        } catch {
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
