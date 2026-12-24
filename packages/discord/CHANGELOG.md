# @randsum/discord

## 0.4.4

### Patch Changes

- Updated dependencies [[`afc38d7`](https://github.com/RANDSUM/randsum/commit/afc38d7f158e68d8254729a4f9b1d5d6a7f0a1a6), [`afc38d7`](https://github.com/RANDSUM/randsum/commit/afc38d7f158e68d8254729a4f9b1d5d6a7f0a1a6)]:
  - @randsum/roller@8.0.0

## 0.4.3

### Patch Changes

- [#1539](https://github.com/RANDSUM/randsum/pull/1539) [`f0c4dfd`](https://github.com/RANDSUM/randsum/commit/f0c4dfd3355bb7fa430ff4deef71602ebafe246b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The MIT licence names its copyright holder as "Alex Jarvis and the RANDSUM contributors", as the notation specification does. The licence terms are unchanged.

## 0.4.2

### Patch Changes

- Updated dependencies [[`310d54e`](https://github.com/RANDSUM/randsum/commit/310d54ed475c66b0396952b9f4302fbcacb3bc65)]:
  - @randsum/roller@7.1.0

## 0.4.1

### Patch Changes

- Updated dependencies [[`b380779`](https://github.com/RANDSUM/randsum/commit/b38077956bd60dd434f99617f4f1332d53639f40)]:
  - @randsum/roller@7.0.0

## 0.4.0

### Minor Changes

- [#1516](https://github.com/RANDSUM/randsum/pull/1516) [`eec4683`](https://github.com/RANDSUM/randsum/commit/eec4683318ab8cb092b7ba1bb1783ea7b803b173) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `require()` works, from Node 20.19 and in bundlers. The packages are still ESM only; their exports no longer hide behind the `import` condition.

### Patch Changes

- [#1511](https://github.com/RANDSUM/randsum/pull/1511) [`865b005`](https://github.com/RANDSUM/randsum/commit/865b0056fc8c1bd94898503c25731c5eb5bb65b9) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Update `discord-api-types` to 0.38.63.
- Updated dependencies [[`eec4683`](https://github.com/RANDSUM/randsum/commit/eec4683318ab8cb092b7ba1bb1783ea7b803b173), [`26169c1`](https://github.com/RANDSUM/randsum/commit/26169c1077d571ce61ef9a1778c8cf6b6bb03ecb), [`59a2ccc`](https://github.com/RANDSUM/randsum/commit/59a2ccc7de59e25ff87c8c96bed0a8389a4da064)]:
  - @randsum/roller@6.1.0

## 0.3.0

### Minor Changes

- [#1494](https://github.com/RANDSUM/randsum/pull/1494) [`820de40`](https://github.com/RANDSUM/randsum/commit/820de4000325bed0c924d8c5bf20dc626fb6b172) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `verifyDiscordRequest` (and so `createWorker`) now refuses a request whose signed timestamp is more than five minutes from the clock, so a captured interaction can't be replayed later. It exports `SIGNATURE_HEADER`, `TIMESTAMP_HEADER` and `TIMESTAMP_WINDOW_SECONDS`, and takes an optional `now` for tests.

## 0.2.0

### Minor Changes

- [#1461](https://github.com/RANDSUM/randsum/pull/1461) [`c2b7fd9`](https://github.com/RANDSUM/randsum/commit/c2b7fd9495c5b3131087e72fd047fbc1bd44a9ad) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Grow a bot past dice without leaving the kit: commands can defer (the reply is edited in through the webhook), answer autocomplete, use subcommands and groups, and read the user, guild, channel and locale. Views may mix builders with raw Components V2 JSON. `createWorker` takes a `fallback` for a bot's own routes, an optional `interactionsPath` and an `onError` hook. `dispatchInteraction` is now async.

## 0.1.0

### Minor Changes

- [#1457](https://github.com/RANDSUM/randsum/pull/1457) [`b6592ca`](https://github.com/RANDSUM/randsum/commit/b6592cae222deafcde96e2d4657c04294de7f034) Thanks [@alxjrvs](https://github.com/alxjrvs)! - New package: `@randsum/discord`, the Discord dice bot kit the RANDSUM bot is built on. `createWorker` serves Discord's HTTP interactions from a Cloudflare Worker (signature check, dispatch, never a 500); `gameCommand` makes a whole slash command from any `@randsum/games` subpath's `inputs` and `roll`, replying with the roll's headline, effects, dice and a Reroll button; `rollContainer`, `renderLanes`, `encodeReroll` and `registerCommands` cover hand-built commands. A starter Worker lives in `templates/discord-bot`.

### Patch Changes

- Updated dependencies [[`73cf0c6`](https://github.com/RANDSUM/randsum/commit/73cf0c6f1563413d7abc47331c9744ebc4299b6e)]:
  - @randsum/roller@5.1.0
