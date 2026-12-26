# @randsum/discord

A Discord dice bot kit for [RANDSUM](https://randsum.dev). It covers the parts
every dice bot rebuilds: request verification, dispatch, reroll buttons,
roll replies, and slash commands made straight from a game's spec. It serves
Discord's HTTP interactions from a Cloudflare Worker (or any runtime with
`fetch`), so there is no gateway connection and no bot token at runtime.

```bash
bun add @randsum/discord @randsum/games @randsum/roller @discordjs/builders
```

## A bot in one file

```ts
import { createWorker, gameCommand } from '@randsum/discord'
import { inputs, roll } from '@randsum/games/daggerheart'

export const commands = [gameCommand({ name: 'dh', game: 'daggerheart', inputs, roll })]

export default createWorker({ commands, footer: 'Dice by My Bot' })
```

`/dh` gets its options from the Daggerheart spec (modifier, advantage,
Difficulty, with their bounds and choices), and its reply from what the roll
announces: `Success with Hope`, `+1 Hope`, the dice, and a Reroll button.

Point your application's Interactions Endpoint URL at the Worker, set
`DISCORD_PUBLIC_KEY` in `wrangler.jsonc` vars, and register the commands from
a deploy step:

```ts
import { registerCommands } from '@randsum/discord'
import { commands } from './src/bot'

const token = process.env.DISCORD_TOKEN
if (token === undefined) throw new Error('Set DISCORD_TOKEN')
await registerCommands({ applicationId, token, commands })
```

The starter, the template repository
[RANDSUM/discord-bot-template](https://github.com/RANDSUM/discord-bot-template),
is a complete Worker with `/roll` and a game command. Press **Use this
template** there, or:

```bash
bunx degit RANDSUM/discord-bot-template my-bot
```

## Your own commands

A `Command` is its slash command `data` and a `buildView(context)` that
returns containers. `rollContainer` draws the reply; `renderLanes` draws a
roll's dice; `encodeReroll` puts a Reroll button on it.

Each bot extends the same shape for its own needs: `context.user`,
`guildId` and `subcommand`; `autocomplete`; an async `buildView` with
`defer: true` for slow work; `handleComponent` for its own buttons; raw
Components V2 JSON in a view; and on `createWorker`, `onError` and a
`fallback` for any paths of its own (the kit adds no routes beyond
interactions and `GET /health`).

| Export | What it does |
| --- | --- |
| `createWorker` | The Worker: verify, dispatch, `GET /health`, `fallback` |
| `gameCommand`, `gameContainer` | A game's slash command, or just its reply |
| `rollContainer`, `renderTrace`, `renderLanes` | Reply containers and dice |
| `encodeReroll`, `decodeReroll` | Reroll state in a button id |
| `dispatchInteraction` | One interaction in, one response out |
| `commandContext` | A context for tests, every field defaulted |
| `verifyDiscordRequest` | Ed25519 signature check; refuses a timestamp more than five minutes off (a replay) |
| `registerCommands` | Register commands with Discord |

MIT licensed.
