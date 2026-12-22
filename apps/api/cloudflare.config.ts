import { bindings, type CloudflareConfig, defineConfig } from 'cf/config'

// Cloudflare Worker for api.randsum.dev: the /v1 REST API and the /mcp remote
// MCP server (the Claude connector's URL). `cf deploy` hands the build to
// Wrangler, which bundles the TypeScript entry itself, so like the bot this app
// has no `build` script; its workspace dependencies must be built first, because
// their exports point at dist. Bundler options live in wrangler.config.ts.
// Annotated because the repo builds with isolatedDeclarations.
const config: CloudflareConfig = defineConfig({
  worker: {
    name: 'randsum-api',
    entrypoint: './src/index.ts',
    // Matches the other Workers (scripts/check-workspace-scripts.ts holds them
    // equal). Raise it alongside a wrangler upgrade, not by reflex: a date newer
    // than the local workerd makes `cf dev` refuse to start.
    compatibilityDate: '2026-12-07',
    // Declared here, not passed on the command line, so a deploy cannot detach
    // the hostname that docs, skills and every configured connector call. The
    // zone is on Cloudflare, so the first deploy creates the DNS record and
    // certificate.
    domains: ['api.randsum.dev'],
    // No workers.dev or preview URLs: api.randsum.dev is the only front door.
    workersDev: false,
    previewUrls: false,
    // Workers Issues groups this Worker's errors (uncaught throws, 5xx,
    // console.error) so they can be watched; source maps point them at src/.
    observability: {
      enabled: true,
      issues: { enabled: true }
    },
    env: {
      // Per-IP request ceiling across every route. Cloudflare counts per
      // location, so this is a brake on a runaway script, not an exact quota.
      // The namespace id is any integer unique within the account.
      RATE_LIMITER: bindings.rateLimit({
        namespace: '1701',
        simple: { limit: 120, period: 60 }
      })
    }
  }
})

export default config
