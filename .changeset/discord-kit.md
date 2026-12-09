---
'@randsum/discord': minor
---

New package: `@randsum/discord`, the Discord dice bot kit the RANDSUM bot is built on. `createWorker` serves Discord's HTTP interactions from a Cloudflare Worker (signature check, dispatch, never a 500); `gameCommand` makes a whole slash command from any `@randsum/games` subpath's `inputs` and `roll`, replying with the roll's headline, effects, dice and a Reroll button; `rollContainer`, `renderLanes`, `encodeReroll` and `registerCommands` cover hand-built commands. A starter Worker lives in `templates/discord-bot`.
