# Operations Runbook — Deploy, Rollback & DR

_Last verified against source: 2026-12-22. Covers all deployable apps in this monorepo._

This is the operational counterpart to each app's `AGENTS.md` (which covers development).
It documents how each surface is hosted, deployed, rolled back, and recovered.

## Surface map

| Surface            | App                                             | Host                | Trigger                  | URL                   |
| ------------------ | ----------------------------------------------- | ------------------- | ------------------------ | --------------------- |
| Docs site          | `apps/site`                                     | **Cloudflare**      | green CI on `main`       | randsum.dev           |
| Notation spec      | `apps/site` (`--mode notation`, static)         | **Cloudflare**      | green CI on `main`       | notation.randsum.dev  |
| Roller app         | `apps/site` (`--mode app`, static)              | **Cloudflare**      | green CI on `main`       | app.randsum.dev       |
| REST API + MCP     | `apps/api`                                      | **Cloudflare**      | green CI on `main`       | api.randsum.dev       |
| Discord bot        | `apps/discord-bot`                              | **Cloudflare**      | green CI on `main`       | bot.randsum.dev       |
| npm packages       | `packages/roller`, `games`, `mcp`, `ui`, `discord`, `notation-spec` | npm registry | changesets on merge | npmjs.com/org/randsum |

DNS and registration for `randsum.dev` are both on Cloudflare (nameservers
`davina`/`rajeev`.ns.cloudflare.com), and every Cloudflare surface above
serves from a Worker with a custom domain.

> Config sources: `apps/site/cloudflare/cloudflare.config.ts`, one Worker per `--mode`:
> `site` (`randsum.dev` and `www`, the `randsum-site` Worker), `notation` (the spec at
> `notation.randsum.dev`, static assets deployed to the `randsum-rdn` Worker) and `app` (the
> Roller app at `app.randsum.dev`, the `randsum-app` Worker); `apps/api/cloudflare.config.ts`
> (`api.randsum.dev`, the `randsum-api` Worker) and `apps/discord-bot/cloudflare.config.ts`.
> Each declares its hosts in `domains`. Every Worker deploys with Cloudflare's `cf` CLI
> (`cf deploy`, which hands the bundle to Wrangler). The site's config lives in its own
> workspace, `apps/site/cloudflare/`, because cf run beside `astro.config.mjs` hands the
> build to Astro and expects an adapter the site does not use; from there it deploys the
> assets `bun run build` already wrote. Deployment runs from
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

- **site** — `output: 'static'`, no adapter, deployed as static assets. Its one
  script (`apps/site/src/worker.ts`) answers only `/__usage`, the anonymous page
  count; every other request is served without it. Redirects live in `apps/site/public/_redirects`. Deploy
  with `bun run --filter @randsum/site deploy` (`cf deploy --mode site` in
  `apps/site/cloudflare/`).
- The workflow calls the shared Deploy from
  [alxjrvs/ci](https://github.com/alxjrvs/ci), the one deploy path every
  JRVS.works site uses. The trigger is `workflow_run` on CI: nothing deploys
  unless CI concluded `success` for a push (or a manual CI run) on `main`'s head,
  and each job checks out the commit CI tested. A run whose commit is no longer
  the head skips, because the newer commit's run deploys it; if that run is
  red, nothing ships until `main` is green again. The surfaces deploy one after
  another.
- Each surface (site, bot, commands, api) has its own GitHub environment
  (`randsum-site`, `randsum-bot`, `randsum-commands`, `randsum-api`), and
  deploys only when a file its `paths` names changed since that environment's
  last successful deploy, so a cancelled or failed deploy has its changes
  carried by the next one. To roll back on purpose, use the rollback commands
  below.
- Workflow credentials (`CLOUDFLARE_API_TOKEN`, `DISCORD_TOKEN`,
  `NOTATION_SPEC_PUSH_TOKEN`) live in the `randsum` 1Password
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
site job deploys that directory with `cf deploy --mode notation`, static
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

There is no re-run for a run that never existed. Run CI by hand on `main`
instead; its green run deploys whatever changed:

```bash
gh workflow run ci.yml --ref main
```

To redeploy a surface that changed nothing (drift, a lost secret), open the
**Deploy (Cloudflare)** run for `main`'s current head (its CI must be green) and
use **Re-run job** on that surface's Deploy job: a re-run ignores `paths` and
deploys again. A run for an older commit just skips again. A re-run
does not overwrite dashboard edits: see
[Rollback](#rollback--roll-back-to-a-previous-version).

**Confirm a merge actually deployed** — a green PR says nothing about the push
that followed it:

```bash
gh api "repos/RANDSUM/randsum/actions/runs?head_sha=$(git rev-parse origin/main)" --jq '.total_count'
```

`0` means no workflow ran for that commit at all: run CI by hand. A CI run with
a deploy run that skipped means CI was red, nothing a surface ships from changed,
or a newer commit had already landed on `main`.

### Rollback — roll back to a previous version

Workers keeps every uploaded version, so rollback needs no rebuild:

```bash
bun run --cwd apps/site/cloudflare wrangler deployments list --name randsum-site
bun run --cwd apps/site/cloudflare wrangler rollback --name randsum-site [<version-id>]
```

Same shape for `randsum-rdn` and `randsum-app` (also from `apps/site/cloudflare`),
`randsum-api` and `randsum-discord-bot` (from their own app directory). This is atomic and
reversible — rolling back does not delete newer versions.

Wrangler stays installed in every app (cf bundles through it), and these
commands name the Worker with `--name`, so they need no config file and work
for every Worker.

Keep rollouts at 100%, and change a Worker in its `cloudflare.config.ts`, never
in the dashboard. In CI, `cf deploy` stops instead
of overwriting a Worker that has an active traffic split (a gradual
`wrangler versions deploy`), whose dashboard settings differ from the config, or
that was last changed through Cloudflare's script API. The deploy job goes red
and a re-run stops the same way. Copy any setting worth keeping into the config,
then overwrite the rest by hand:

```bash
bun run --cwd apps/api cf deploy --force   # or apps/discord-bot
bun run --cwd apps/site/cloudflare cf deploy --mode site --force   # or notation, app
```

A rollback is a 100% deploy of an older version, so it is not a traffic split.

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
  are registered with Cloudflare Registrar and on its nameservers. The `randsum.io` zone holds only
  its redirect rule. Keep the registrar credentials
  and the Cloudflare account documented in the password vault. The zone holds
  six proxied names — the apex, `www`, `notation` (the spec Worker), `app`,
  `api` and `bot` — all pointing at Workers custom domains.
- The old Netlify DNS zones (`randsum.dev`, `randsum.io`) were deleted on
  2026-10-30. Nothing RANDSUM-related is left on Netlify.
- **Re-attaching `randsum.dev`:** its Custom Domains (the apex and `www`) are
  declared in `domains` for `--mode site` in `apps/site/cloudflare/cloudflare.config.ts`,
  so the next deploy should bring them back; re-run the site's Deploy first. If the
  site still answers 522 or 530, or does not resolve, while deploys are green:
  1. Cloudflare dashboard → Workers & Pages → `randsum-site` → Settings →
     Domains & Routes → Add → Custom Domain. Add `randsum.dev`, then
     `www.randsum.dev`. Cloudflare creates the DNS record and the certificate;
     delete a leftover record of the same name first if it objects.
  2. Check that the `www` to apex Redirect Rule still exists (see the note under
     the surface map).
  3. Run `bun scripts/smoke-live.ts`.
- **A trailing-slash redirect returns 307, not 301**, because Workers Static
  Assets hardcodes it and `html_handling` cannot change it. This is not a
  regression to chase: pages emit `<link rel="canonical">` and the sitemap uses
  the trailing-slash form, so the canonical URL is declared explicitly. The
  `/spec` redirects in `apps/site/public/_redirects` are 301s, a different
  mechanism from the hardcoded trailing-slash 307.

---

## Cloudflare Worker — the Discord bot (apps/discord-bot → bot.randsum.dev)

The bot is `apps/discord-bot/cloudflare.config.ts`, deployed with `cf deploy` by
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
  `cloudflare.config.ts`, and it verifies signatures rather than producing them.
- `bot.randsum.dev` is declared in `domains`, so a deploy
  cannot silently detach the hostname Discord calls. Discord stores an absolute
  URL and never rediscovers it.
- The app has **no `build` script**. `cf deploy` has Wrangler compile
  `src/worker/index.ts` itself; only `@randsum/roller` and `@randsum/games` are built first, because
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

Observability is enabled in `cloudflare.config.ts`, so Workers Logs in the dashboard
is the durable view. A fault there is logged at error level with its name,
message and stack, and the API and MCP server do the same; a user's own mistake
is not logged. A Cloudflare alert, "RANDSUM API and bot errors", emails when these
rise well above normal.
`.github/workflows/smoke-live.yml` probes the endpoint after each deploy and every
three hours.

If the endpoint is healthy but a command misbehaves, it is a registry problem,
not a transport one — see the next section.

### Slash command registration

The gateway process reconciled the command registry on every boot; the Worker
never writes it. The `commands` deploy job does instead: after the bot deploy it
runs `deploy-commands`, one idempotent bulk-overwrite PUT of the whole barrel,
whenever `src/commands/**` or `deploy-commands.ts` changed since its last
successful deploy, and on every re-run.
It fails red if `DISCORD_TOKEN` is missing from the 1Password Environment.

That closes the gap behind #1191, which renamed `/su` to `/salvageunion` without a
registration write: every invocation timed out for a week while the bot was
healthy. A stale registry is invisible from the endpoint probe above, so if one is
suspected, repair it by re-running the `commands` job (see above).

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

- Fully reproducible from git: `cf deploy` from a clean checkout is
  complete, because `DISCORD_PUBLIC_KEY` is committed rather than a Worker secret.
- The non-git state is the **Discord application** itself — the Interactions
  Endpoint URL and the registered command list. Keep the application's owner/team
  membership documented so the token can always be rotated.
- Losing `bot.randsum.dev` (zone or custom domain) takes the bot down with no
  failing deploy to point at, since Discord never rediscovers the URL.

---

## Cloudflare Worker — the API (apps/api → api.randsum.dev)

`apps/api/cloudflare.config.ts` (the `randsum-api` Worker), deployed with `cf deploy` by the `api` job of
`.github/workflows/deploy-cloudflare.yml`. It serves `/v1` and `/mcp`, the URL behind
the Claude connector and the plugin's `.mcp.json`. Like the bot it has no `build`
script: roller, games and mcp are built first, then `cf deploy` has Wrangler compile `src/index.ts`.

```bash
bun run --filter '@randsum/api^...' build
bun run --filter @randsum/api deploy
bun run --cwd apps/api wrangler rollback --name randsum-api [<version-id>]
```

It is fully reproducible from git; its custom domain recreates the DNS record
and certificate on deploy.

---

## Live checks

`scripts/smoke-live.ts` asks every service to do its job once: one roll, the MCP
tool list, the bot's refusal of an unsigned request, the `/spec/` redirect, the
game schema and the Roller app. The **Live checks** workflow runs it after each
deploy and every three hours, and `.github/workflows/notify-red.yml` posts to
Slack when it fails. It needs no credentials, so run it from anywhere:

```bash
bun scripts/smoke-live.ts
```

---

## Rotating credentials

Every workflow credential lives in the `randsum` 1Password Environment; GitHub
holds only the service account that reads it. To rotate one, make the new value,
replace it in 1Password, prove it works, and only then revoke the old one. Account
names and recovery details stay in 1Password, never in this public repo.

| Credential | Make a new one | Prove it | Then |
| --- | --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare dashboard → My Profile → API Tokens, with the same permissions as the current token | Re-run one surface's job in the latest **Deploy (Cloudflare)** run | Delete the old token |
| `NOTATION_SPEC_PUSH_TOKEN` | GitHub → Settings → Developer settings → Fine-grained tokens: `RANDSUM/notation-spec` only, Contents read and write | `gh workflow run sync-notation-spec.yml --ref main` | Revoke the old token. It expires, so note the date in 1Password |
| `OP_SERVICE_ACCOUNT_TOKEN` | 1Password → Developer → Service accounts: rotate `randsum-ci`, read-only on this Environment | Update the GitHub organization secret, then re-run a deploy job | Let the old token expire |
| `DISCORD_TOKEN` | See [Token rotation](#token-rotation-discord_token): a reset revokes the old one at once | Re-run the `commands` job | Nothing |

npm needs no token: packages publish through Trusted Publishing.

---

## npm packages (roller, games, mcp, ui, discord, notation-spec)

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
