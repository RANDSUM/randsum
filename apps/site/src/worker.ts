/**
 * The randsum-site Worker script, the `entrypoint` of `--mode site` in
 * cloudflare/cloudflare.config.ts. Every page is a static asset; the script
 * runs only for the anonymous page count (`runWorkerFirst`), answered by `kithtown/worker/usage`: no cookie, no
 * address, no account. Anything else that reaches it goes to the assets.
 */
import { handleUsage, USAGE_PATH, type UsageDataset } from 'kithtown/worker/usage'

interface Env {
  /** The built site (the `ASSETS` binding in cloudflare/cloudflare.config.ts). */
  readonly ASSETS: { fetch(request: Request): Promise<Response> }
  /** Anonymous page counts, an Analytics Engine dataset. Unset, nothing is counted. */
  readonly USAGE?: UsageDataset
  /** At most 120 page counts a minute per address, so a script cannot flood them. */
  readonly USAGE_LIMIT?: {
    limit(options: { key: string }): Promise<{ success: boolean }>
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname !== USAGE_PATH) return env.ASSETS.fetch(request)
    const key = request.headers.get('cf-connecting-ip') ?? 'unknown'
    if (env.USAGE_LIMIT && !(await env.USAGE_LIMIT.limit({ key })).success)
      return new Response(null, { status: 204 })
    return handleUsage(request, env.USAGE, { site: 'randsum.dev' })
  }
}
