# @randsum/discord

## 0.1.0

### Minor Changes

- [#1457](https://github.com/RANDSUM/randsum/pull/1457) [`b6592ca`](https://github.com/RANDSUM/randsum/commit/b6592cae222deafcde96e2d4657c04294de7f034) Thanks [@alxjrvs](https://github.com/alxjrvs)! - New package: `@randsum/discord`, the Discord dice bot kit the RANDSUM bot is built on. `createWorker` serves Discord's HTTP interactions from a Cloudflare Worker (signature check, dispatch, never a 500); `gameCommand` makes a whole slash command from any `@randsum/games` subpath's `inputs` and `roll`, replying with the roll's headline, effects, dice and a Reroll button; `rollContainer`, `renderLanes`, `encodeReroll` and `registerCommands` cover hand-built commands. A starter Worker lives in `templates/discord-bot`.

### Patch Changes

- Updated dependencies [[`73cf0c6`](https://github.com/RANDSUM/randsum/commit/73cf0c6f1563413d7abc47331c9744ebc4299b6e)]:
  - @randsum/roller@5.1.0
