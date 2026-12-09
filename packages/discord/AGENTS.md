# @randsum/discord

The Discord dice bot kit: what every RANDSUM bot rebuilds, for Discord's HTTP
interactions on Cloudflare Workers (or any runtime with `fetch` and WebCrypto
Ed25519). `apps/discord-bot` is built on it, so every change ships to our own
bot first.

## Layout

One entry, `src/index.ts`, re-exporting:

- `src/worker.ts`: `createWorker({ commands })`, a Worker's default export:
  `GET /health`, Ed25519 verification, ping, dispatch, never a 500.
- `src/verify.ts`: `verifyDiscordRequest`, the whole security boundary. It
  verifies the raw body and fails closed.
- `src/dispatch.ts`: `Command` (`data`, `buildView`, optional `describeError`
  and `handleComponent`), `dispatchInteraction`, error replies. No mentions are
  ever parsed. A `hidden` option makes a reply ephemeral. Pure, so tests need
  no Worker.
- `src/options.ts`: `CommandContext` and `optionsFromPayload`, the slice of
  an interaction a command reads.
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
dependencies. `@randsum/ui` is a devDependency bundled into `dist` (bunup
`noExternal`), so a bot never installs Lit. Never import a `@randsum/ui`
element here: only its headless entries.

## Starter

`templates/discord-bot/` at the repo root is the starter a new bot copies. It
is not a workspace member; `__tests__/template.test.ts` typechecks its source
against this package.
