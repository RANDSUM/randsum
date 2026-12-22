import { bindings, type CloudflareConfig, defineConfig } from 'cf/config'

// Cloudflare Worker for the Discord bot — HTTP interactions.
//
// THIS IS THE BOT. Discord POSTs every interaction to the domain below, and
// there is no second transport: the gateway process and its Render host were
// both removed. A failed or skipped deploy here is a user-visible outage, not a
// fallback to something else.
//
// `cf deploy` hands the build to Wrangler, which bundles the TypeScript entry
// directly, which is why this app has no `build` script — there is no artifact
// to produce ahead of the deploy. Bundler options live in wrangler.config.ts.
// Annotated because the repo builds with isolatedDeclarations.
const config: CloudflareConfig = defineConfig({
  worker: {
    name: 'randsum-discord-bot',
    entrypoint: './src/worker/index.ts',
    // Kept at or below the date the pinned wrangler's workerd supports: a newer
    // one makes `cf dev` refuse to start, and local testing is the only way to
    // exercise this before Discord is pointed at it.
    compatibilityDate: '2026-12-07',
    // Declared here rather than passed on the deploy command, so a deploy that
    // forgets it cannot silently detach the hostname Discord is configured to
    // call. Discord stores an absolute URL and never rediscovers it, so losing
    // this domain takes the bot down with no failing deploy to point at.
    //
    // Owning the hostname also keeps the Discord side independent of the
    // account's workers.dev subdomain, which is a Cloudflare account detail and
    // not something Discord's config should depend on.
    domains: ['bot.randsum.dev'],
    // No workers.dev or preview URLs: Discord only calls bot.randsum.dev.
    workersDev: false,
    previewUrls: false,
    // Workers Issues groups this Worker's errors (uncaught throws, 5xx,
    // console.error) so they can be watched; source maps point them at src/.
    observability: {
      enabled: true,
      issues: { enabled: true }
    },
    env: {
      // DISCORD_PUBLIC_KEY is committed, deliberately, reversing what an earlier
      // revision of this config argued.
      //
      // It is not a credential. It verifies Discord's signatures; it cannot
      // produce one. Only Discord holds the private half, so publishing this
      // lets nobody forge an interaction — the threat model is backwards from a
      // token's.
      //
      // The reason to commit it rather than store it as a secret is that a
      // secret makes the Worker un-reproducible from the repo: CI deploys keep
      // working (secrets survive a deploy), so a missing key shows up only on a
      // fresh environment, as every request 401ing with nothing in the diff to
      // explain it. Committed, `cf deploy` from a clean checkout is complete.
      //
      // The tradeoff accepted: pointing this Worker at a different Discord app
      // is now a code change. That is the better failure mode — it shows up in
      // review.
      DISCORD_PUBLIC_KEY: bindings.text(
        'fa40a08dc912843e0082cfc56ff312bfc6e20cf5306976871c16c14c72cbef11'
      )
    }
  }
})

export default config
