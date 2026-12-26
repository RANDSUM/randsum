# @randsum/api — api.randsum.dev

## Overview

Private Cloudflare Worker serving `https://api.randsum.dev`. Never published to npm. Two surfaces:

- **`/v1/*`**: the public, keyless REST API. Dice notation (`/v1/roll`, `/v1/validate`), game rolls
  (`/v1/games`, `/v1/games/{game}/roll`) and uniform random integers (`/v1/random`). GET takes
  query parameters; POST takes the same fields as a JSON object.
- **`/mcp`**: the `@randsum/mcp` server over Streamable HTTP, stateless, JSON responses. This is the
  URL behind the Claude custom connector and the plugin's `.mcp.json`.

There is one MCP server, not two. `/mcp` imports `handleMcpRequest` from `@randsum/mcp/remote`,
and `/v1` calls the same tool handlers (`rollNotation`, `validateNotationInput`, `rollGame`), so a
REST roll and an MCP tool call return the same shapes from the same code.

## Structure

```
apps/api/
  src/
    index.ts   # Worker entry: CORS, rate limit, body decoding, /mcp and /v1 dispatch
    v1.ts      # handleV1(): decoded request -> { status, body }. Pure, never throws.
    random.ts  # Unbiased crypto integers (rejection sampling); injectable word source for tests
    oauth.ts   # No-op OAuth server (discovery, /register, /authorize, /token) for clients that insist on sign-in
    body.ts    # cappedBytes(): reads a body only up to a route's cap
  __tests__/   # v1 routes, random, and the Worker end to end (MCP included)
  cloudflare.config.ts  # the Worker: name, domain, rate limit, observability (cf CLI)
  wrangler.config.ts    # bundler options for the Wrangler build cf delegates to
```

## Commands

```bash
bun run dev        # cf dev (build workspace deps first)
bun run deploy     # cf deploy (CI does this: deploy-cloudflare.yml `api` job)
bun run test       # bun test
bun run typecheck  # bun check
bun run check      # typecheck + test
```

`@randsum/roller`, `@randsum/games` and `@randsum/mcp` resolve to their `dist/`, so run the root
`bun run build` first.

## Notes

- **No `build` script.** `cf deploy` has Wrangler compile `src/index.ts` at deploy time; the app is in
  `BUILD_EXEMPT` in `scripts/check-workspace-scripts.ts`, like the bot.
- **Custom domain** `api.randsum.dev` is declared in `cloudflare.config.ts`, so the first deploy creates
  its DNS record and certificate. workers.dev and preview URLs are off.
- **Rate limit**: the `RATE_LIMITER` binding (120 requests / 60 s per `CF-Connecting-IP`).
  Cloudflare counts per location, so it is a brake, not a quota. `Env.RATE_LIMITER` is optional so
  tests run without it.
- **Body caps**: a `/v1` POST body may be 4 KB and an `/mcp` body 16 KB, counted in bytes. A
  declared Content-Length over the cap is refused before reading (413), and a body without one is
  read only until it passes the cap (`cappedBytes` in `body.ts`). The OAuth endpoints read 8 KB at
  most and treat a larger body as empty.
- **Query strings**: a bare `%` (`?notation=d%`) cannot be decoded, so the 400 tells the caller to
  send it as `%25`.
- **Caching**: `/v1` and `/v1/games` are cacheable for 5 minutes; everything that rolls or draws
  is `no-store`.
- **Dice randomness** is the roller's default (`Math.random`); `/v1/random` uses
  `crypto.getRandomValues`.
- **OAuth shim**: the directory listing declares OAuth, so Claude runs discovery, dynamic client
  registration and the code flow before connecting. `oauth.ts` answers every step without storing
  anything or asking the user; `/mcp` never reads the token and keeps working with none.
  `/authorize` only redirects to `claude.ai`/`claude.com` over https and to loopback, so it is not
  an open redirect.
- Adding a route: extend `handleV1` and the `index()` listing in `v1.ts`, test it in
  `__tests__/v1.test.ts`, and document it under `apps/site/src/content/docs/api/` and
  the `dice-rolling` skill.
