# @randsum/discord

## 12.0.0

### Patch Changes

- Updated dependencies [[`a650fe1`](https://github.com/RANDSUM/randsum/commit/a650fe105c8b8369822cedc5819a09f7510840da), [`04dc9f8`](https://github.com/RANDSUM/randsum/commit/04dc9f843b91b49da07b89e3559ff1f1c9049b57)]:
  - @randsum/roller@12.0.0

## 11.0.0

### Major Changes

- [#1564](https://github.com/RANDSUM/randsum/pull/1564) [`a38edb9`](https://github.com/RANDSUM/randsum/commit/a38edb90e8e0615133882096a6d78d62f2889737) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `renderTrace` writes no sum line for a record without a total (dice with words on their faces), following roller 11's `total: null`. Node.js 20 or later is required.

### Patch Changes

- Updated dependencies [[`a38edb9`](https://github.com/RANDSUM/randsum/commit/a38edb90e8e0615133882096a6d78d62f2889737)]:
  - @randsum/roller@11.0.0

## 10.2.0

### Minor Changes

- [#1560](https://github.com/RANDSUM/randsum/pull/1560) [`7690a17`](https://github.com/RANDSUM/randsum/commit/7690a179c9f7231d1e8ae00adc5e3a4e1d88fe69) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `createSeededRandom` (and the MCP `roll` tool's `seed`) now gives unrelated rolls for nearby seeds. It was a bare linear congruential generator, so seeds 0 to 19 all rolled a 2 on `1d6`, and consecutive seeds gave almost the same dice. It now mixes the seed with SplitMix32 into sfc32 and returns 53 random bits per number. The same seed still always gives the same rolls, but not the rolls it gave before this release: a seed stored or shared before it rolls different dice now.

### Patch Changes

- Updated dependencies [[`710a45c`](https://github.com/RANDSUM/randsum/commit/710a45cb067551241dc1409975d9cd308c19ea9e), [`9b4d771`](https://github.com/RANDSUM/randsum/commit/9b4d77194cd39a382d683c5d4ce7d8b677d458a1), [`7690a17`](https://github.com/RANDSUM/randsum/commit/7690a179c9f7231d1e8ae00adc5e3a4e1d88fe69)]:
  - @randsum/roller@10.2.0

## 10.1.0

### Minor Changes

- [#1559](https://github.com/RANDSUM/randsum/pull/1559) [`02e689a`](https://github.com/RANDSUM/randsum/commit/02e689aafbd15749377d6bee40a5743ae926978b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Released as 10.1.0 alongside roller, games and mcp, so every RANDSUM package carries the same version. Both pick up roller 10.1.0's canonical step descriptions.

### Patch Changes

- Updated dependencies [[`33c5eb4`](https://github.com/RANDSUM/randsum/commit/33c5eb4a59a758d2d5e1d3526ab136e0c6f64330), [`41a0040`](https://github.com/RANDSUM/randsum/commit/41a0040a1db70a58711989face335ed2a77e83bf), [`6b4bfb6`](https://github.com/RANDSUM/randsum/commit/6b4bfb63b4363b3f9d4688abbd0f39d1b05d4755)]:
  - @randsum/roller@10.1.0

## 10.0.0

### Major Changes

- [#1553](https://github.com/RANDSUM/randsum/pull/1553) [`2622b80`](https://github.com/RANDSUM/randsum/commit/2622b8019380baa9183b972908cd33cb36a888d5) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Every published RANDSUM package moves to 10.0.0 together with the spec-first roller, so the version number alone tells you which packages belong to the same release.

### Minor Changes

- [#1550](https://github.com/RANDSUM/randsum/pull/1550) [`dcc43cb`](https://github.com/RANDSUM/randsum/commit/dcc43cb3e512d55323c694a0acd5a7c36412a31f) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roll records are complete for every kind of roll. `roll()` returns `expressions`, each argument's expression tree as it ran, with every node's notation and value, so parentheses, pool groups and dice times dice show how the dice reach the total. Each step of a record now holds `pool` (the dice after it, in order) and `origins` (where each die was before it), and a step that sets the total, such as Count, holds `total`. These fields are required on roller's result types, which ship in roller's next major; code that builds `RollStep` or `RollerRollResult` values by hand needs them. A repeat's later evaluations get keys of their own (`Roll 1 (2)`).
  
  `<randsum-roll-steps>`, the readout and the Claude roll card draw a workings row for each operation and pool group, and every die keeps its own lane even beside dice with the same value; records stored before this release still draw. `@randsum/discord` adds `renderWorkings(result)` for the same rows as a code block.

- [#1548](https://github.com/RANDSUM/randsum/pull/1548) [`2b8d8ee`](https://github.com/RANDSUM/randsum/commit/2b8d8ee7eeea616da638c52cfa232c125b382159) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roller runs on a new engine built from the RANDSUM Dice Notation spec (RDN 0.11.0) and its conformance suite. Its lexer reads every token from the spec's lexicon, the same data the Rust port uses, so the TypeScript and Rust rollers accept exactly the same notation. A seeded `randomFn` gives the same dice as before for every die but draw dice (`DD6`), whose shuffle changed. Rolling from notation is as fast as before or faster.
  
  What changes for callers:
  
  - **`roll()` takes notation and numbers only.** Options objects are no longer input: write `roll('4d6L')`, or build the string (`` roll(`${n}d6L`) ``). Anything that is neither notation nor a whole number of sides throws `ValidationError`. `notationToOptions`, `optionsToNotation`, `optionsToDescription`, `modifiersToNotation`, `modifiersToDescription` and the `RollOptions` type are gone; `validateNotation(notation).options` reads notation as plain objects.
  - **Records describe themselves once.** Each record holds `argument`, `notation`, `description` and `label` at the top, and `parameters` is a plain object (`{ quantity, sides, arithmetic, modifiers, key }`, plus `faces`, `numericFaces`, `draw` or `geometric` for special dice) without copies of them.
  - **`steps` replace `modifierLogs` and `@randsum/roller/trace`.** Each record's `steps` are recorded as the roll runs: the dice as rolled, one step per modifier in the order it ran (its notation, its description, the dice it kept, removed and added, and any replacements or explosion chains), then the arithmetic. `traceRoll`, `formatAsMath` and the `./trace` subpath are removed.
  - **Rolls replay exactly.** A result's `draws` are every face drawn, in order: `roll(notation, { randomFn: createReplayRandom(result.draws) })` repeats the roll. `createQueueRandom` is removed; use `createReplayRandom`.
  - **`removedDice` and `diceMaximum` are removed** from `@randsum/roller/results`: a record's `steps` show the removed dice.
  - **Invalid notation always throws `NotationParseError`**, whatever the reason: a typo, a modifier that cannot apply (`1d6L`), a limit (`10000d6x101`) or a character the notation can't hold. Messages are new and name the spec section, and `context.position` points at the problem. A `randomFn` that answers outside `[0, 1)` throws `RollError`.
  - **Dice with word faces take no modifiers** (`3d{fire,ice}L`), as the spec says: words have no order and no total.
  - **`**N` takes no label** (`2d6**2[fire]`), and **`g6ms{<9}` is valid**, as the grammar says.
  - **Special dice keep their label** in their record (`2dF[luck]`).
  - **`tokenize`** returns the lexer's tokens: an operator and its number stay one token (`+5`), a token's category is its feature's verb in the spec, and text the lexer cannot read is one `unknown` token rather than being read past.
  - `validateNotation`, `isDiceNotation`, `notation()` and `tokenize` read notation through the same parser as `roll()`, so they always agree with it.
  
  `@randsum/games`: `rollTable` and `rollColumnsTable` take `dice` as notation (`{ dice: '3d12' }`), and every game rolls from notation, so its records read as notation. `@randsum/ui` draws a roll's steps from the record's `steps`; step words are the roller's descriptions (`Drop lowest`, `Reroll 1`), and its notation field explains invalid notation with the roller's reason. `@randsum/discord`'s `renderTrace` reads a record's `steps` (`TraceableRollRecord` is now `{ steps, rolls, total }`), and `formatAsMath` moves there from roller. `@randsum/mcp` reports `INVALID_NOTATION` for every notation the spec rejects.

### Patch Changes

- Updated dependencies [[`dcc43cb`](https://github.com/RANDSUM/randsum/commit/dcc43cb3e512d55323c694a0acd5a7c36412a31f), [`3cb17b6`](https://github.com/RANDSUM/randsum/commit/3cb17b62c5a9c386ed148db47077a8fbff143728), [`2b8d8ee`](https://github.com/RANDSUM/randsum/commit/2b8d8ee7eeea616da638c52cfa232c125b382159), [`2622b80`](https://github.com/RANDSUM/randsum/commit/2622b8019380baa9183b972908cd33cb36a888d5)]:
  - @randsum/roller@10.0.0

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
