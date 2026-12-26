# @randsum/discord

The Discord dice bot kit: what every RANDSUM bot rebuilds, for Discord's HTTP
interactions on Cloudflare Workers (or any runtime with `fetch` and WebCrypto
Ed25519). `apps/discord-bot` is built on it, so every change ships to our own
bot first.

## Layout

One entry, `src/index.ts`, re-exporting:

- `src/worker.ts`: `createWorker({ commands })`, a Worker's default export:
  `GET /health`, Ed25519 verification, ping, dispatch, never a 500. A bot's
  own routes go in `fallback` (any request that is not an interaction POST),
  never a new kit route; `interactionsPath` limits interactions to one path,
  and `onError` sees every failure the reply hides.
- `src/verify.ts`: `verifyDiscordRequest`, the whole security boundary. It
  verifies the raw body and fails closed.
- `src/dispatch.ts`: `Command` (`data`, `buildView`, optional `defer`,
  `autocomplete`, `describeError` and `handleComponent`), the async
  `dispatchInteraction`, error replies. No mentions are ever parsed. A
  `hidden` option makes a reply ephemeral. A `defer` command answers at once
  and edits the original message through the webhook (`fetch` is injectable,
  `waitUntil` keeps the Worker alive), so tests still need no Worker. A view
  may mix builders and raw Components V2 JSON. `SyncCommand` is a command
  whose view is built synchronously (what `gameCommand` returns).
- `src/options.ts`: `CommandContext` and `optionsFromPayload`, the slice of
  an interaction a command reads: options (subcommands and groups flattened,
  the focused option for autocomplete), user, guild, channel and locale.
  `commandContext` builds one for tests.
- `src/reroll.ts`: reroll state in a button's `custom_id` (100 characters at
  most; an id that does not fit means no button, never a truncated id). A
  reroll posts a new message, so a bystander cannot overwrite a roll.
- `src/view.ts`: `rollContainer`, the one Components V2 reply shape, with a
  `footer` (default `Dice by RANDSUM`); `renderTrace`; Discord's text limits.
- `src/lanes.ts`: `renderLanes`/`lanesOr`, the Lanes layout in a code block,
  drawn by `lanesText` from `@randsum/ui/lanes-text`.
- `src/game.ts`: `gameCommand({ name, game, inputs, roll })`, a whole slash
  command from a `@randsum/games` subpath: options from the spec's `inputs`,
  the reply from what the roll announces (via `describeGameRoll` from
  `@randsum/ui/game-roll`). `gameContainer` is the reply alone.
- `src/spec.ts`: `withSpecRange`/`withSpecChoices` for hand-built options.
- `src/register.ts`: `registerCommands`, the bulk-overwrite PUT, for a deploy
  step (never the Worker).

## Dependencies

`@discordjs/builders`, `discord-api-types` and `@randsum/roller` are runtime
dependencies. `@randsum/ui` (published from RANDSUM/ui) is a devDependency
bundled into `dist` (bunup `noExternal`), so a bot never installs Lit. A UI
fix reaches bots only after a discord release that picks it up. Never import a `@randsum/ui`
element here: only its headless entries.

## Starter

The starter a new bot copies is the template repository
RANDSUM/discord-bot-template. Its CI runs its commands against the published
packages every week, and Dependabot moves its pins to a new major.
