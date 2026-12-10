# Operations Runbook — Deploy, Rollback & DR

_Last verified against source: 2026-10-30. Covers all deployable apps in this monorepo._

This is the operational counterpart to each app's `AGENTS.md` (which covers development).
It documents how each surface is hosted, deployed, rolled back, and recovered.

## Surface map

| Surface            | App                                             | Host                | Trigger                  | URL                   |
| ------------------ | ----------------------------------------------- | ------------------- | ------------------------ | --------------------- |
| Docs site          | `apps/site`                                     | **Cloudflare**      | green CI on `main`       | randsum.dev           |
| Notation spec      | `apps/site` (`wrangler.notation.jsonc`, static) | **Cloudflare**      | green CI on `main`       | notation.randsum.dev  |
| Roller app         | `apps/site` (`wrangler.app.jsonc`, static)      | **Cloudflare**      | green CI on `main`       | app.randsum.dev       |
| REST API + MCP     | `apps/api`                                      | **Cloudflare**      | green CI on `main`       | api.randsum.dev       |
| Discord bot        | `apps/discord-bot`                              | **Cloudflare**      | green CI on `main`       | bot.randsum.dev       |
| npm packages       | `packages/roller`, `games`, `mcp`, `ui`, `notation-spec` | npm registry | changesets on merge | npmjs.com/org/randsum |

DNS for `randsum.dev` is on Cloudflare (nameservers
`davina`/`rajeev`.ns.cloudflare.com; registrar moving from Hover to Cloudflare
Registrar, transfer started 2026-10-30), and every Cloudflare surface above
serves from a Worker with a custom domain.

> Config sources: `apps/site/wrangler.jsonc`, `apps/site/wrangler.notation.jsonc`
> (the spec at `notation.randsum.dev`, static assets deployed to the `randsum-rdn` Worker),
> `apps/site/wrangler.app.jsonc` (the Roller app at `app.randsum.dev`, the `randsum-app`
> Worker, whose custom domain route creates its DNS record),
> `apps/api/wrangler.jsonc` (`api.randsum.dev`, the `randsum-api` Worker, likewise) and
> `apps/discord-bot/wrangler.jsonc`. Deployment runs from
> `.github/workflows/deploy-cloudflare.yml`. There are no other deploy configs.
>
> **randsum.dev is the only docs front page.** `randsum.io` and `www.randsum.io` 301 to
> the Roller app at `https://app.randsum.dev/` through a Redirect Rule in the `randsum.io`
> zone (to randsum.dev from 2026-10-30, retargeted to the app 2026-10-31; randsum.io no
> longer points at the deleted Expo app's hosting, #1121). The site Worker
> sets `workers_dev: false` and `preview_urls: false`, so it has no `*.workers.dev` copy.
> `www.randsum.dev` must 301 to the apex through a Redirect Rule in the `randsum.dev` zone,
> because static assets answer before the Worker and cannot redirect by hostname.

---

## History

Every surface moved to Cloudflare on 2026-08-18, and Netlify and Render were removed
from the repo and their accounts by 2026-09-01. How that was done, including the DNS
audit and the decommission, is in the PRs that did it: #1226 through #1236.

## Cloudflare (apps/site → randsum.dev)

The Astro site is a Worker with a custom domain, deployed from
`.github/workflows/deploy-cloudflare.yml` once CI is green on `main`. Its build
also writes the notation spec (`dist-notation/`) and the Roller app
(`dist-app/`); randsum.dev 301s `/spec` and `/conformance/` to
`notation.randsum.dev` (see below).

- **site** — `output: 'static'`, no adapter, deployed as an assets-only Worker
  (no script). Redirects live in `apps/site/public/_redirects`. Deploy
  `apps/site/wrangler.jsonc`.
- The trigger is `workflow_run` on CI: nothing deploys unless CI concluded
  `success` for a push to `main`, and the jobs check out the commit CI tested.
  The `plan` job diffs that commit against the commit the last successful
  CI-triggered deploy shipped, so a deploy the concurrency group cancelled has
  its changes carried by the next one; a change to any of
  `apps/{site,discord-bot,api}/**`, `packages/**`, `plugins/**`, `llms.txt`,
  `.bun-version`, `bun.lock` or the workflow itself runs every deploy job. Each run records its commit in its run name (`Deploy <sha>`), and
  `plan` reads it back from there. If the commit is *older* than the last
  deployed one — a CI re-run on an earlier `main` commit — `plan` deploys
  nothing and says so in a notice, rather than roll every surface and the
  command registry back. That refused run still concludes success under its
  older title, so `plan` reads the last 50 successful runs and picks the newest
  commit by ancestry, skipping any recorded commit that a later one descends
  from. Only when there is no earlier deploy in that window, or it is on an
  unrelated history, does `plan` deploy everything. To roll back on purpose, use
  the rollback commands below. Redeploying an unchanged surface is a no-op
  version upload, so this costs CI minutes rather than correctness. A manual run
  can narrow to one surface — see below.
- Workflow credentials (`CLOUDFLARE_API_TOKEN`, `DISCORD_TOKEN`,
  `NOTATION_SPEC_PUSH_TOKEN`, `CODECOV_TOKEN`) live in the `randsum` 1Password
  Environment. GitHub holds only the org secret `OP_SERVICE_ACCOUNT_TOKEN` (the
  `randsum-ci` service account, read-only on that Environment) and the org
  variable `OP_ENVIRONMENT_ID`; `.github/actions/op-env` loads the values into a
  job, masked.
- Without `CLOUDFLARE_API_TOKEN` every deploy job **fails
  red** with an `::error::` line: there is no second host, so a missing or
  renamed secret must not read as green. New **version IDs** in the deploy log
  are the proof a deploy happened.

### Deploy

Merge to `main` — the deploy runs once CI is green. To deploy by hand:

```bash
bun run --filter '@randsum/roller' build
bun run --filter '@randsum/games' build
bun run site:build
bun run --filter @randsum/site deploy
bun run --filter @randsum/site deploy:notation   # notation.randsum.dev (the spec)
bun run --filter @randsum/site deploy:app        # app.randsum.dev (the Roller app)
```

### notation.randsum.dev — the spec's host

The notation spec is served at `notation.randsum.dev`. Astro builds its pages
under `/spec/` with the site; `apps/site/scripts/build-notation.ts` lifts them
into `apps/site/dist-notation/` (the last step of the site's `build`), and the
site job deploys that directory from `apps/site/wrangler.notation.jsonc`, static
assets only, right after the site itself. randsum.dev keeps no copy:
`apps/site/public/_redirects` sends `/spec`, `/spec/*` and `/conformance/*`
there with a 301, path kept.

The config deploys to the **existing `randsum-rdn` Worker**, the one that has
always served this host. Its `notation.randsum.dev` Custom Domain lives on that
Worker rather than in any config file, so a new deploy under the same name keeps
the hostname and its DNS record. Do not delete the `randsum-rdn` Worker and do
not detach its custom domain.

After a deploy, the first two must print 200 and the last two a 301 with the
shown `location`:

```bash
curl -sI https://notation.randsum.dev/ | grep -i -E '^HTTP'                                    # 200
curl -sI https://notation.randsum.dev/conformance/v0.9.0.json | grep -i -E '^HTTP'             # 200
curl -sI https://randsum.dev/spec/v/0.9.0/ | grep -i -E '^(HTTP|location)'                     # 301 → https://notation.randsum.dev/v/0.9.0/
curl -sI https://randsum.dev/conformance/v0.9.0.json | grep -i -E '^(HTTP|location)'           # 301 → https://notation.randsum.dev/conformance/v0.9.0.json
```

### Deploying when no deploy ran

**A merge to `main` is not a guarantee that anything deployed.** On 2026-09-01
the merge of #1235 produced ZERO workflow runs — not the deploy, not CI, not
CodeQL. `actions/runs?head_sha=<sha>` returned `total_count: 0` twenty minutes
later. GitHub dropped the push event; the workflow was correct and had run
normally for the merge forty minutes before. With no CI run there is no
`workflow_run` either, and a red CI run deploys nothing by design.

There is no re-run for a run that never existed, so `workflow_dispatch` is the
way out. A manual run deploys main as it stands, without the CI gate, so check
main is green first:

```bash
gh workflow run deploy-cloudflare.yml --ref main                    # all surfaces
gh workflow run deploy-cloudflare.yml --ref main -f surface=bot     # just the bot
gh workflow run deploy-cloudflare.yml --ref main -f surface=site    # randsum.dev, notation, app
gh workflow run deploy-cloudflare.yml --ref main -f surface=api     # api.randsum.dev
```

Or use the **Run workflow** button on the workflow's Actions page. It shares the
`deploy-cloudflare` concurrency group with the CI-triggered runs, so a manual
run queues behind an in-flight deploy rather than racing it.

**Confirm a merge actually deployed** — a green PR says nothing about the push
that followed it:

```bash
gh api "repos/RANDSUM/randsum/actions/runs?head_sha=$(git rev-parse origin/main)" --jq '.total_count'
```

`0` means no workflow ran for that commit at all. Dispatch manually. A CI run with
no deploy run after it means CI was red, or `plan` found nothing to deploy.

### Rollback — roll back to a previous version

Workers keeps every uploaded version, so rollback needs no rebuild:

```bash
bun run --cwd apps/site wrangler deployments list --name randsum-site
bun run --cwd apps/site wrangler rollback --name randsum-site [<version-id>]
```

Same shape for `randsum-rdn`, `randsum-app` and `randsum-api` (from their own
app directory) and `randsum-discord-bot`. This is atomic and
reversible — rolling back does not delete newer versions.

> **`wrangler rollback` restores code, not configuration.** Custom domains,
> routes and vars live on the Worker rather than in the version, so a rollback
> will not undo a bad `routes` change. Fix that by deploying a corrected config.

### DR notes

- The site is fully reproducible from source; loss of Cloudflare state is
  recoverable by re-running the deploy commands above. That includes the
  `notation.randsum.dev` spec (`bun run --filter @randsum/site
  deploy:notation`); if the `randsum-rdn` Worker itself is
  lost, re-add `notation.randsum.dev` as its Custom Domain after deploying.
- The non-git state is **DNS and the zones**: `randsum.dev` and `randsum.io`
  are on Cloudflare nameservers, with both registrations moving from Hover to
  Cloudflare Registrar (started 2026-10-30). The `randsum.io` zone holds only
  its redirect rule. Keep the registrar credentials
  and the Cloudflare account documented in the password vault. The zone holds
  six proxied names — the apex, `www`, `notation` (the spec Worker), `app`,
  `api` and `bot` — all pointing at Workers custom domains.
- The old Netlify DNS zones (`randsum.dev`, `randsum.io`) were deleted on
  2026-10-30. Nothing RANDSUM-related is left on Netlify.
- **Owner action outstanding:** finish the Hover → Cloudflare Registrar
  transfers for `randsum.dev` and `randsum.io`, then close the Hover account.
- **A trailing-slash redirect returns 307, not 301**, because Workers Static
  Assets hardcodes it and `html_handling` cannot change it. This is not a
  regression to chase: pages emit `<link rel="canonical">` and the sitemap uses
  the trailing-slash form, so the canonical URL is declared explicitly. The
  `/spec` redirects in `apps/site/public/_redirects` are 301s, a different
  mechanism from the hardcoded trailing-slash 307.

---

## Cloudflare Worker — the Discord bot (apps/discord-bot → bot.randsum.dev)

The bot is `apps/discord-bot/wrangler.jsonc`, deployed by
`.github/workflows/deploy-cloudflare.yml` once CI is green on `main`. Discord POSTs each
interaction to `https://bot.randsum.dev/`, set as the application's Interactions
Endpoint URL.

**There is no second transport.** The discord.js gateway process and its Render
host were both removed on 2026-09-01 — `render.yaml`, `src/index.ts`,
`src/events/`, and the gateway-only utilities are gone. A skipped or broken
deploy here is a user-visible outage with nothing behind it, which is the main
thing that changed about operating this service.

- The Worker needs **no `DISCORD_TOKEN`**. HTTP interactions are authenticated by
  request signature, so the most sensitive credential is simply not deployed. The
  token lives only as `DISCORD_TOKEN` in the `randsum` 1Password Environment,
  for command registration.
  `DISCORD_PUBLIC_KEY` is a committed `var`, not a secret — the reasoning is in
  `wrangler.jsonc`, and it verifies signatures rather than producing them.
- `bot.randsum.dev` is declared in `routes` as a `custom_domain`, so a deploy
  cannot silently detach the hostname Discord calls. Discord stores an absolute
  URL and never rediscovers it.
- The app has **no `build` script**. Wrangler compiles `src/worker/index.ts`
  itself; only `@randsum/roller` and `@randsum/games` are built first, because
  the Worker imports them through workspace subpath exports.

### Deploy

Merge to `main`. To deploy by hand:

```bash
bun run --filter '@randsum/roller' --filter '@randsum/games' build
bun run --filter @randsum/discord-bot deploy
bun run --filter @randsum/discord-bot deploy-commands   # if a command changed
```

### Triage — "the bot is down"

Unlike the gateway process, this endpoint is directly probeable — which removes
most of the old triage. A signed request is required for a 200, but an unsigned
POST proves the Worker is running and rejecting correctly:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' -X POST https://bot.randsum.dev/ \
  -H 'content-type: application/json' -d '{"type":1}'
```

| Response | Meaning |
| --- | --- |
| `401` | **Healthy.** The Worker is up and refusing an unsigned request, which is exactly what Discord's own endpoint validation checks. |
| `405` | Healthy, but you sent a GET — only POST is handled. |
| `530` / `522` | The route or custom domain is detached. Redeploy with the config above; do not chase it in Discord's settings. |
| timeout / `5xx` | Worker exception. Read the logs. |

```bash
bun run --cwd apps/discord-bot wrangler tail --name randsum-discord-bot   # live
```

Observability is enabled in `wrangler.jsonc`, so Workers Logs in the dashboard
is the durable view. **It is the only place bot errors surface** — the Discord
webhook alerting and Healthchecks heartbeat belonged to the gateway process and
did not come along.

If the endpoint is healthy but a command misbehaves, it is a registry problem,
not a transport one — see the next section.

### Slash command registration

The gateway process reconciled the command registry on every boot; the Worker
never writes it. The bot deploy job does instead: after the Worker deploy it runs
`deploy-commands`, one idempotent bulk-overwrite PUT of the whole barrel, whenever
`src/commands/**` or `deploy-commands.ts` changed since the last successful
deploy, and on every manual bot deploy.
It fails red if `DISCORD_TOKEN` is missing from the 1Password Environment.

That closes the gap behind #1191, which renamed `/su` to `/salvageunion` without a
registration write: every invocation timed out for a week while the bot was
healthy. A stale registry is invisible from the endpoint probe above, so if one is
suspected, repair it with `gh workflow run deploy-cloudflare.yml --ref main -f surface=bot`.

(Run `bun run deploy-commands` locally with `DISCORD_GUILD_ID` set for instant
per-guild registration while developing.)

### Rollback

```bash
bun run --cwd apps/discord-bot wrangler deployments list --name randsum-discord-bot
bun run --cwd apps/discord-bot wrangler rollback --name randsum-discord-bot [<version-id>]
```

Atomic, no rebuild, and newer versions are not deleted. As with the site,
**rollback restores code, not configuration** — routes and vars live on the
Worker, so a bad `routes` change is fixed by deploying a corrected config.

A rolled-back command *schema* does not roll back the registry: re-run
`deploy-commands` from the rolled-back checkout.

### Token rotation (`DISCORD_TOKEN`)

The Worker does not hold this token; only command registration uses it.

1. Discord Developer Portal → application → **Bot** → **Reset Token**.
2. Replace `DISCORD_TOKEN` in the `randsum` 1Password Environment (desktop app), and use the new value
   wherever you run `deploy-commands` locally.

Resetting revokes the old token immediately. `DISCORD_CLIENT_ID` is the
application ID, not a secret.

### DR notes

- Fully reproducible from git: `wrangler deploy` from a clean checkout is
  complete, because `DISCORD_PUBLIC_KEY` is committed rather than a Worker secret.
- The non-git state is the **Discord application** itself — the Interactions
  Endpoint URL and the registered command list. Keep the application's owner/team
  membership documented so the token can always be rotated.
- Losing `bot.randsum.dev` (zone or custom domain) takes the bot down with no
  failing deploy to point at, since Discord never rediscovers the URL.

---

## Cloudflare Worker — the API (apps/api → api.randsum.dev)

`apps/api/wrangler.jsonc` (the `randsum-api` Worker), deployed by the `api` job of
`.github/workflows/deploy-cloudflare.yml`. It serves `/v1` and `/mcp`, the URL behind
the Claude connector and the plugin's `.mcp.json`. Like the bot it has no `build`
script: roller, games and mcp are built first, then Wrangler compiles `src/index.ts`.

```bash
bun run --filter '@randsum/api^...' build
bun run --filter @randsum/api deploy
bun run --cwd apps/api wrangler rollback --name randsum-api [<version-id>]
```

It is fully reproducible from git; its custom domain route recreates the DNS record
and certificate on deploy.

---

## npm packages (roller, games, mcp, ui, notation-spec)

Publishing is automated by changesets and npm Trusted Publishing. The flow, the local
fallback and the `workspace:~` rule are in the Releases section of `CONTRIBUTING.md`.

### Rollback

npm does not allow republishing an overwritten version. To "roll back" a bad release:

1. `npm deprecate @randsum/<pkg>@<bad-version> "use <good-version>"` to steer consumers.
2. Publish a new patch version that reverts the change (preferred over `npm unpublish`, which
   is restricted and disruptive).

---

## Incidents

Record an incident's cause and fix in the body of the PR that fixes it, and link that PR
from the related issue.
