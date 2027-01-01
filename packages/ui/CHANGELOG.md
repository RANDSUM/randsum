# @randsum/ui

## 12.0.0

### Patch Changes

- Updated dependencies [[`a650fe1`](https://github.com/RANDSUM/randsum/commit/a650fe105c8b8369822cedc5819a09f7510840da), [`04dc9f8`](https://github.com/RANDSUM/randsum/commit/04dc9f843b91b49da07b89e3559ff1f1c9049b57)]:
  - @randsum/roller@12.0.0
  - @randsum/games@12.0.0

## 11.0.0

### Major Changes

- [#1564](https://github.com/RANDSUM/randsum/pull/1564) [`a38edb9`](https://github.com/RANDSUM/randsum/commit/a38edb90e8e0615133882096a6d78d62f2889737) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `RollResult.total` and `HistoryEntry.total` are `number | null`: a roll of word dice (`2d{fire,ice}`) has no total, and the readout, history and roll steps show its faces instead. The MCP app card now renders such a roll rather than ignoring it. Node.js 20 or later is required.

### Patch Changes

- Updated dependencies [[`a38edb9`](https://github.com/RANDSUM/randsum/commit/a38edb90e8e0615133882096a6d78d62f2889737), [`a38edb9`](https://github.com/RANDSUM/randsum/commit/a38edb90e8e0615133882096a6d78d62f2889737)]:
  - @randsum/games@11.0.0
  - @randsum/roller@11.0.0

## 10.2.0

### Minor Changes

- [#1560](https://github.com/RANDSUM/randsum/pull/1560) [`7690a17`](https://github.com/RANDSUM/randsum/commit/7690a179c9f7231d1e8ae00adc5e3a4e1d88fe69) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `createSeededRandom` (and the MCP `roll` tool's `seed`) now gives unrelated rolls for nearby seeds. It was a bare linear congruential generator, so seeds 0 to 19 all rolled a 2 on `1d6`, and consecutive seeds gave almost the same dice. It now mixes the seed with SplitMix32 into sfc32 and returns 53 random bits per number. The same seed still always gives the same rolls, but not the rolls it gave before this release: a seed stored or shared before it rolls different dice now.

### Patch Changes

- Updated dependencies [[`710a45c`](https://github.com/RANDSUM/randsum/commit/710a45cb067551241dc1409975d9cd308c19ea9e), [`9b4d771`](https://github.com/RANDSUM/randsum/commit/9b4d77194cd39a382d683c5d4ce7d8b677d458a1), [`7690a17`](https://github.com/RANDSUM/randsum/commit/7690a179c9f7231d1e8ae00adc5e3a4e1d88fe69)]:
  - @randsum/roller@10.2.0
  - @randsum/games@10.2.0

## 10.1.0

### Minor Changes

- [#1559](https://github.com/RANDSUM/randsum/pull/1559) [`02e689a`](https://github.com/RANDSUM/randsum/commit/02e689aafbd15749377d6bee40a5743ae926978b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Released as 10.1.0 alongside roller, games and mcp, so every RANDSUM package carries the same version. Both pick up roller 10.1.0's canonical step descriptions.

### Patch Changes

- Updated dependencies [[`33c5eb4`](https://github.com/RANDSUM/randsum/commit/33c5eb4a59a758d2d5e1d3526ab136e0c6f64330), [`41a0040`](https://github.com/RANDSUM/randsum/commit/41a0040a1db70a58711989face335ed2a77e83bf), [`6b4bfb6`](https://github.com/RANDSUM/randsum/commit/6b4bfb63b4363b3f9d4688abbd0f39d1b05d4755)]:
  - @randsum/roller@10.1.0
  - @randsum/games@10.1.0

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
  - @randsum/games@10.0.0

## 0.9.3

### Patch Changes

- Updated dependencies [[`afc38d7`](https://github.com/RANDSUM/randsum/commit/afc38d7f158e68d8254729a4f9b1d5d6a7f0a1a6), [`afc38d7`](https://github.com/RANDSUM/randsum/commit/afc38d7f158e68d8254729a4f9b1d5d6a7f0a1a6)]:
  - @randsum/roller@8.0.0
  - @randsum/games@8.0.0

## 0.9.2

### Patch Changes

- [#1539](https://github.com/RANDSUM/randsum/pull/1539) [`f0c4dfd`](https://github.com/RANDSUM/randsum/commit/f0c4dfd3355bb7fa430ff4deef71602ebafe246b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The MIT licence names its copyright holder as "Alex Jarvis and the RANDSUM contributors", as the notation specification does. The licence terms are unchanged.

## 0.9.1

### Patch Changes

- Updated dependencies [[`442a002`](https://github.com/RANDSUM/randsum/commit/442a002ed2cf82b8853fef7bb895788bcfe7b189), [`310d54e`](https://github.com/RANDSUM/randsum/commit/310d54ed475c66b0396952b9f4302fbcacb3bc65)]:
  - @randsum/games@7.1.0
  - @randsum/roller@7.1.0

## 0.9.0

### Minor Changes

- [#1530](https://github.com/RANDSUM/randsum/pull/1530) [`b380779`](https://github.com/RANDSUM/randsum/commit/b38077956bd60dd434f99617f4f1332d53639f40) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Modifiers now run in the order you write them, the way Foundry VTT and most dice tools apply them, and RANDSUM reads Foundry's dice notation as written. The notation spec moves to RDN 0.10.0.
  
  **Breaking: written order.** `4d6L!` drops the lowest die and then explodes; `4d6!L` explodes and then drops. `2d6+3*2` is (sum + 3) × 2. Every modifier on the dice still runs before any modifier on the total, and arithmetic (`+`, `-`, `*`, `//`, `%`, `**`) must be written last, as Foundry requires: `4d6L+2` rolls, and `4d6+2L` is now an error. An options object's modifiers run in its key order, with the same rule: `{ drop: { lowest: 1 }, explode: true }` drops first. `**` now runs where it is written, like `*`. Notation that would not roll as written is now an error too: a modifier written twice with another between (`4d6!L!`, `2d6+1*2+3`), and a drop by condition after a drop by position (`4d6HD{>5}`; write `4d6D{>5}H`). A wild die written after a drop or keep (`5d6LW`; write `5d6WL`) is an error too, since the drop could remove it. A Keep followed by a Drop that would leave no dice, such as `2d20K1H`, now throws when rolled. An options object that lists a total modifier before `count`, such as `{ plus: 2, count: { greaterThan: 3 } }`, now throws a `ModifierError`, since the count would replace it: put `count` first. It also throws when a negative `plus` and a `minus` are not next to each other (`{ plus: -2, multiply: 2, minus: 1 }`), because notation could only write that as a split repeat: merge them into one `plus`, or keep them together. The `@randsum/ui` roller keys place each modifier where it rolls as written: a count before the total modifiers, a drop beside the drops already there; a key that would make the notation stop rolling does nothing. The `description` and `notation` of a roll list the modifiers in the order they run.
  
  **Foundry VTT spellings.** `kh` keeps the highest dice, so `2d20kh1` rolls advantage; it used to keep the lowest. Foundry's `d`, `dl`, `dh`, `r`, `rr`, `x`, `min`, `max`, `cs`, `cf`, `df`, `even`, `odd` and `ms` read as the RANDSUM modifiers that do the same thing, and a roll's notation shows the RANDSUM form. Foundry modifiers RANDSUM has no equivalent for (`xo`, `x5=10`, `sf`) are an error. A trailing `xN` is still the repeat operator; an `xN` with more notation after it is Foundry's explode on N. A brace-less `R` is Foundry's reroll once (`4d6R<3`); RANDSUM's recursive reroll still takes braces (`4d6R{<3}`).
  
  **Spec.** RDN 0.10.0 states written order (Section 6.3) and the Foundry spellings (Section 8.9), with vectors 108 to 126; 0.9.0 stays published. `rdn-conformance` runs the 0.10.0 vectors.

### Patch Changes

- Updated dependencies [[`b380779`](https://github.com/RANDSUM/randsum/commit/b38077956bd60dd434f99617f4f1332d53639f40)]:
  - @randsum/roller@7.0.0
  - @randsum/games@7.0.0

## 0.8.0

### Minor Changes

- [#1516](https://github.com/RANDSUM/randsum/pull/1516) [`eec4683`](https://github.com/RANDSUM/randsum/commit/eec4683318ab8cb092b7ba1bb1783ea7b803b173) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `require()` works, from Node 20.19 and in bundlers. The packages are still ESM only; their exports no longer hide behind the `import` condition.

- [#1520](https://github.com/RANDSUM/randsum/pull/1520) [`82e5bf1`](https://github.com/RANDSUM/randsum/commit/82e5bf1fd0cca07cadbc2afd6c4422449d286e6c) Thanks [@alxjrvs](https://github.com/alxjrvs)! - - The notation field drops the spaces people write around `+` and `-`, so `d20 + 5` rolls. Any other stray space is named in words.
  - `quiet` on `<randsum-roller>` and its React, Vue, Svelte and Astro forms: results and hints change without being read out, for a page that rolls by itself.

### Patch Changes

- [#1514](https://github.com/RANDSUM/randsum/pull/1514) [`26169c1`](https://github.com/RANDSUM/randsum/commit/26169c1077d571ce61ef9a1778c8cf6b6bb03ecb) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The MCP roll card page (`@randsum/ui/mcp-app-page`) bundles Lit's production build, so it is smaller and no longer prints a development warning.

- [#1509](https://github.com/RANDSUM/randsum/pull/1509) [`4bcad15`](https://github.com/RANDSUM/randsum/commit/4bcad151df233eb80a7abe529409ea48bf371ded) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roll steps always show their whole label. On narrow screens, and for large pools at any width, the labels shrank to unexplained dots; now the label column keeps its width and a wide pool scrolls.

- [#1519](https://github.com/RANDSUM/randsum/pull/1519) [`59a2ccc`](https://github.com/RANDSUM/randsum/commit/59a2ccc7de59e25ff87c8c96bed0a8389a4da064) Thanks [@alxjrvs](https://github.com/alxjrvs)! - - Dice with words on their faces, such as `2d{fire,ice}`, say what they show. The MCP `roll` tool adds `faces` to the pool, the roller and the roll card show the words in place of a total that means nothing, and `wordFaces(record)` in `@randsum/roller/results` returns them.
  - `optionsToNotation` writes a `sides` array as a custom die: `{ sides: [2, 3, 5] }` is `1d{2,3,5}`, where it was `1d3`. A face that notation cannot hold, such as one with a comma, throws a `NotationParseError`.
  - `suggestNotationFix` returns only valid notation that keeps every part of the roll, or `undefined`. It now reads spellings from other dice tools: `4d6dl1` becomes `4d6L`, `4d6r<2` becomes `4d6R{<2}`, `5d10>=7` becomes `5d10S{7}`.
  - `@randsum/mcp/remote` exports `faultRecord`, an unexpected error's name, message and stack as an object for a log.
- Updated dependencies [[`eec4683`](https://github.com/RANDSUM/randsum/commit/eec4683318ab8cb092b7ba1bb1783ea7b803b173), [`26169c1`](https://github.com/RANDSUM/randsum/commit/26169c1077d571ce61ef9a1778c8cf6b6bb03ecb), [`59a2ccc`](https://github.com/RANDSUM/randsum/commit/59a2ccc7de59e25ff87c8c96bed0a8389a4da064)]:
  - @randsum/roller@6.1.0
  - @randsum/games@6.1.0

## 0.7.0

### Minor Changes

- [#1486](https://github.com/RANDSUM/randsum/pull/1486) [`1a8387c`](https://github.com/RANDSUM/randsum/commit/1a8387c0f282d6e4b3f04476f3f1bd9d5a48f468) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `@randsum/ui` no longer names the SRD.town kit: the optional `@srdtown/ui` peer is gone, and `@randsum/ui/ssr` no longer imports `@srdtown/ui/ssr`. Kith.town (the kit's new name) uses RANDSUM, never the other way round. To server-render Kith.town tags alongside the dice in one call, import `@kithtown/ui/ssr` before `renderToString`. The roller still takes a page's `--st-*` theme roles where its `--rsui-*` tokens are unset.

## 0.6.0

### Minor Changes

- [#1477](https://github.com/RANDSUM/randsum/pull/1477) [`e316e78`](https://github.com/RANDSUM/randsum/commit/e316e78a417735814298587e1c9b4af880ed3971) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `@srdtown/ui` is now an optional peer dependency instead of a dependency, so installing `@randsum/ui` no longer installs the SrdTown kit. The theme fallbacks to the kit's `--st-*` roles are plain CSS and need nothing installed. `@randsum/ui/ssr` still renders `st-*` tags, so install `@srdtown/ui` beside it (as you already install `@lit-labs/ssr`). The peer range now accepts the kit's 1.x.

## 0.5.1

### Patch Changes

- [#1472](https://github.com/RANDSUM/randsum/pull/1472) [`864b80e`](https://github.com/RANDSUM/randsum/commit/864b80edad730d6bbc66dcdf8a156fb3bc468005) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `<randsum-rolls-by>` no longer loads the roller's shared stylesheet chunk (about 26 KB), so a page that shows only the stamp downloads only the stamp. When it upgrades a server-rendered stamp whose link has keyboard focus, it gives focus back to the new link.

## 0.5.0

### Minor Changes

- [#1470](https://github.com/RANDSUM/randsum/pull/1470) [`2e5dae8`](https://github.com/RANDSUM/randsum/commit/2e5dae8d1706e2d24ac4de5b6e3a1ba206778df3) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `<randsum-rolls-by>` takes `target` (React, Vue, Astro and Svelte too): `target="_blank"` opens randsum.dev in a new tab with `rel="noopener"`. `@randsum/ui` now depends on `@srdtown/ui` `>=0.4.0 <1`, so a site on any 0.x kit from 0.4 on gets one copy of it.

## 0.4.0

### Minor Changes

- [#1465](https://github.com/RANDSUM/randsum/pull/1465) [`720e681`](https://github.com/RANDSUM/randsum/commit/720e6818bb26691b3f0c4d1e9f230cbf2669cf45) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Add `<randsum-rolls-by>`, the "Rolls by RANDSUM" footer stamp: "Rolls by" and the RANDSUM mark in one colour, linked to randsum.dev, with `variant` (`outline`, `knockout`) and `mark-only`. React and Vue wrappers, an Astro component and Svelte types come with it.

- [#1469](https://github.com/RANDSUM/randsum/pull/1469) [`3ca605d`](https://github.com/RANDSUM/randsum/commit/3ca605db42e199f8e526a1802bbf8259c5c9d248) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `@randsum/ui` now extends `@srdtown/ui`. Every `--rsui-*` token falls back to the matching `--st-*` theme role, so a page themed for the kit themes the roller too. `@randsum/ui/ssr` renders `st-*` tags as well as `randsum-*` ones, and it now renders `<randsum-rolls-by>`, which it used to leave empty. The Rolls by RANDSUM stamp is now one line of the surrounding text tall (`1lh`), so it no longer adds height to a footer.

## 0.3.0

### Minor Changes

- [#1462](https://github.com/RANDSUM/randsum/pull/1462) [`85b6559`](https://github.com/RANDSUM/randsum/commit/85b6559861b4e5dbbbba581063734c1bf3d33e94) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Every component is a Lit element first, with a wrapper for each framework:
  
  - New `<randsum-game-card>` (`@randsum/ui/game-card`, plus `react/game-card` and `vue/game-card`) shows any `@randsum/games` result: the total, the game's headline and effects, and every step of the dice.
  - New Astro components for every element at `@randsum/ui/astro/<element>`. They render on the server and upgrade in the browser.
  - New React and Vue `Scope` wrappers.
  - `@randsum/ui/ssr` adds `renderElement(tag, properties)` and `elementMarkup`.
  - A table roller's `rows` and `columns`, a game card's `roll` and the roll steps' `records` can be set as JSON attributes.
  - Accessibility: result and step groups no longer create landmarks, so a page can hold many rollers. The table roller's row list is labelled.

- [#1460](https://github.com/RANDSUM/randsum/pull/1460) [`fc4767b`](https://github.com/RANDSUM/randsum/commit/fc4767b97e49ad4e31411e17896ea5a19ede66a7) Thanks [@alxjrvs](https://github.com/alxjrvs)! - New `<randsum-table-roller>` (`@randsum/ui/table-roller`, plus `react/table-roller` and `vue/table-roller`): rolls on a table the page owns through `@randsum/games/tables` and shows the row it landed on. It is unstyled, with `part`s for `::part()` styling, so a site such as salvageunion.io keeps its own design. `@randsum/ui` now depends on `@randsum/games`.

### Patch Changes

- Updated dependencies [[`68ef7f6`](https://github.com/RANDSUM/randsum/commit/68ef7f62447299eb8537090e1fdf2baf3d65317b)]:
  - @randsum/games@6.0.0

## 0.2.0

### Minor Changes

- [#1456](https://github.com/RANDSUM/randsum/pull/1456) [`323c264`](https://github.com/RANDSUM/randsum/commit/323c26426b5d7fad3af4e1805d653a383698cf36) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Add `@randsum/ui/lanes-text` (the Lanes layout as monospace text, moved from the Discord bot) and `@randsum/ui/game-roll` (`describeGameRoll`, a game roll's title, headline and effects in words). The MCP card shows a game's headline and effects when the roll announces them.

### Patch Changes

- Updated dependencies [[`73cf0c6`](https://github.com/RANDSUM/randsum/commit/73cf0c6f1563413d7abc47331c9744ebc4299b6e)]:
  - @randsum/roller@5.1.0

## 0.1.2

### Patch Changes

- [#1449](https://github.com/RANDSUM/randsum/pull/1449) [`efff138`](https://github.com/RANDSUM/randsum/commit/efff13808ac61659d6af5fe12a4ecb68caa8ed6b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Compact roller: the result card is rounded on every corner, the status line no longer shows through behind it, and a wrapped result fits without scrolling.

## 0.1.1

### Patch Changes

- [#1445](https://github.com/RANDSUM/randsum/pull/1445) [`d36d665`](https://github.com/RANDSUM/randsum/commit/d36d6652f2312296230b1cd57fc07b602667afe0) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Point the npm homepage of roller, games and ui at their live docs pages: roller and games linked to pages that 404, and ui linked to GitHub instead of randsum.dev/ui. mcp is released alongside the engine.

## 0.1.0

### Minor Changes

- [#1417](https://github.com/RANDSUM/randsum/pull/1417) [`b9f0dc8`](https://github.com/RANDSUM/randsum/commit/b9f0dc89064de072222ec09bfb35e595c14b078e) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roll steps follow each die. `<randsum-readout>` and `<randsum-roll-steps>` (and the React, Vue, Svelte and native components) take a `layout`: `lanes` (the default; Max and the MCP App card) gives each die a column that carries it down until a step changes it, with explosions branching into new lanes and a Result row; `stacks` (Compact and Mini) keeps one row of the final dice with what each changed die was stacked above it. Step names and pips take their modifier's ink through new `--rsui-ink-*` tokens (`--rsui-line` for the lanes), plus and minus show as green and red cells, and the native theme gains the same colours.

- [#1411](https://github.com/RANDSUM/randsum/pull/1411) [`bbe38ff`](https://github.com/RANDSUM/randsum/commit/bbe38ffe42255602e1dd480acae592a9871fb408) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Explosion chains: the explode, compound, penetrate, explode-sequence and wild-die logs carry `explosions`, each die that exploded and the dice its chain rolled (and, for a compounding die, what it became), and `traceRoll` passes them to its steps. The roll steps in `@randsum/ui` (every roller size, the MCP App card and the native components) draw each chain as the die, then an arrow to each die it rolled.

- [#1406](https://github.com/RANDSUM/randsum/pull/1406) [`1509886`](https://github.com/RANDSUM/randsum/commit/1509886c13df85a0baeca50433eb803cfe8928ca) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The MCP server's `roll` and `roll_game` tools now come with an MCP App: in Claude and any other host that supports MCP Apps, a roll shows as a card with the total, every step of the dice and a Roll again button, themed to the host.
  
  - **`@randsum/ui/mcp-app`**: `<randsum-mcp-app>`, which speaks the MCP Apps protocol to its host, shows the server's roll in the readout and asks the host to call the tool again for a reroll. It never rolls on its own.
  - **`@randsum/ui/mcp-app-page`**: the element as one self-contained HTML page, exported as a string.
  - **`@randsum/mcp`**: serves that page as the `ui://randsum/roll.html` resource and points `roll` and `roll_game` at it. Each roll's records travel in the result's `_meta` for the card; the structured result and text are unchanged.

- [#1422](https://github.com/RANDSUM/randsum/pull/1422) [`eaa74d8`](https://github.com/RANDSUM/randsum/commit/eaa74d88c67fffd35587cee93ab2571acc6c5454) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Each roll step row now shows the notation that made it (`4d6`, `R{1}`, `!`, `L`, `+2`) in its modifier's ink, with the description (`Reroll Exactly 1`) on hover and as its accessible name, in every roller size, the MCP app card and the native components. `TimelineRow` gains `notation`; its `label` is the description, and the initial row's is the core roll's (`Roll 4 6-sided dice`). The notation input colours each modifier in the same ink as its step row, on the web and React Native.

- [#1384](https://github.com/RANDSUM/randsum/pull/1384) [`570ad79`](https://github.com/RANDSUM/randsum/commit/570ad79abfe6fdf589554c04abeb9f69f8e77610) Thanks [@alxjrvs](https://github.com/alxjrvs)! - First release of `@randsum/ui`: the RANDSUM roller as Web Components, built
  with Lit. `<randsum-roller>` (`@randsum/ui/roller`) is the whole roller in one
  element, with `size="mini"`, `"compact"` (the default) or `"max"`. Every part
  is its own element and entry (`/notation-field`, `/roll-button`,
  `/status-line`, `/key-pad`, `/preset-list`, `/readout`, `/roll-steps`), and
  `<randsum-scope>` (`/scope`) gives the parts inside it one shared state with no
  script. Styles live in each element's Shadow DOM and are themed with
  `--rsui-*` custom properties set on any ancestor. Thin wrappers ship for React
  (`/react/*`, React 18 and 19) and Vue (`/vue/*`, with `v-model`), and
  `/svelte` types the tags for Svelte 5, and `/ssr` renders the elements on
  the server as Declarative Shadow DOM so they show before any script runs; plain HTML, htmx and Astro use the tags
  directly. `/roller-state`, `/keys`, `/presets` and `/check` are the
  framework-free state, keys, presets and notation check.
  
  For React Native and Expo, `/native/*` is the same roller built from native
  views on the same state: `/native/roller` in all three sizes, each part, and
  `/native/theme` (light and dark tokens and `RollerThemeProvider`).

### Patch Changes

- [#1391](https://github.com/RANDSUM/randsum/pull/1391) [`66edbb8`](https://github.com/RANDSUM/randsum/commit/66edbb8c47bfc1205e5fa53317fceb4f44c8a96d) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roller, games and MCP fixes from the core audit.
  
  - **Unique exemptions repeat.** `U{...}` lets the listed values repeat (spec 6.5.3), so `3d2U{1}` and `7d6U{1}` now roll instead of throwing. A pool is rejected only when it has fewer distinct faces than dice and no exempt value is one of its faces: `7d6U` and `7d6U{7}` still throw. Custom faces count distinct values, so `3d{1,1,2}U` is rejected up front instead of failing after 99 rerolls.
  - **Modifier errors read once.** A modifier's error was wrapped twice ("Modifier error for "unique": Modifier error for "unique": ...") and lost its context. It now propagates as thrown, and a non-RANDSUM error (a bug) is no longer reported as a `ModifierError`.
  - **`validateNotation` means it rolls.** Notation that parses but cannot roll (`2d6L3`, `3d2U`, `1d6R{7}`, `99999d6`) was reported valid. It is now invalid with the reason `roll()` would give, and the invalid result has a new optional `error.code` (`INVALID_NOTATION`, or for example `MODIFIER_ERROR`). The MCP `validate` tool inherits this, and `@randsum/ui`'s field shows the modifier's reason.
  - **Geometric dice.** Their description said they roll until a 1 and count the rolls, and left out the quantity; it now reads `Roll 3g6 (geometric: roll again on each 6, summing all rolls)`. A geometric die now takes only total modifiers (`+`, `-`, `*`, `//`, `%`, `**`): `g6L` or `3g6#{>6}` throws "Pool modifiers are not supported on geometric dice", because a geometric pool holds every roll, not one value per die. Spec 0.9.0 rev. 5 states the rule (Section 4.3) and adds error vectors 60 and 61. It also corrects Section 4.6: Custom Faces dice may take a quantity.
  - **Error class names** survive minification: `constructor.name` is `ModifierError`, `SchemaError` and so on, not a single letter.
  - **Game inputs.** Generated `roll()` functions checked an integer input only when it was already a number, so an untyped caller's `pbta({ stat: '3' })` rolled a total of 9300 and `pbta({})` rolled `2d6+NaN`. A required integer is now always checked, and an optional one whenever it is given. A bare value where an input object is expected (root-rpg `roll(2)`) throws `SchemaError` instead of silently using defaults.
  - **Codegen.** `generateCode` rejects the `markDice`/`keepMarked` modify ops, which it never implemented, instead of generating a roll without the filter. Refreshing remote tables now applies `dataPath`.
  - **MCP.** The `roll` tool reports invalid notation with the `INVALID_NOTATION` code.

- [#1388](https://github.com/RANDSUM/randsum/pull/1388) [`10ed309`](https://github.com/RANDSUM/randsum/commit/10ed309ff230783be2a7056fb31beaa7c4ef8884) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Correct documentation and descriptions found in a doc accuracy audit. Geometric dice (`gN`) now describe themselves as rolling again on each maximum face and summing every roll, which is what they do, instead of "roll until 1". The `!i` and `!r` modifier docs list the right size sequences, the reroll docs say `max` caps how many dice are rerolled, the games README and schema descriptions match the current API, and the UI README and roller header describe the current mini and compact layouts.

- [#1413](https://github.com/RANDSUM/randsum/pull/1413) [`fc1f638`](https://github.com/RANDSUM/randsum/commit/fc1f638b27a246e15440f84708b8b151bec00122) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roll steps give the initial roll more prominence than the modifier steps: an ink, bold label, larger dice, and a rule before the steps that follow. Applies to every roller size, the MCP app card and the native components.

- [#1415](https://github.com/RANDSUM/randsum/pull/1415) [`2d29804`](https://github.com/RANDSUM/randsum/commit/2d298043e25f471f33863c77362aa1a1f5e3b61d) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roll steps call the first row "Initial Rolls" (was "Rolled") and frame it with a quiet border, in every roller size, the MCP app card and the native components.

- [#1414](https://github.com/RANDSUM/randsum/pull/1414) [`05ec9b7`](https://github.com/RANDSUM/randsum/commit/05ec9b7b69b283ee7d912e339a9b95acf3d0be01) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Labelled dice show their label in roll results.
  
  - **Games label their pools.** Each named dice pool and conditional pool in a game spec now rolls with its name as the record's `label`, so Daggerheart's records read `Hope`, `Fear`, and `Advantage` or `Disadvantage`.
  - **The roll steps name a pool by its label.** In a multi-pool roll, a pool with a label (from a game, or `[fire]` in notation) shows the label in plain text where it showed the notation; a pool without one keeps its notation in code. The same goes for the native components and the MCP App card, whose title for a game roll now reads `Hope + Fear`.

- [#1418](https://github.com/RANDSUM/randsum/pull/1418) [`82bc198`](https://github.com/RANDSUM/randsum/commit/82bc19837799d2d64cf4ced1b5f8c7c950f9ab21) Thanks [@alxjrvs](https://github.com/alxjrvs)! - In the `lanes` layout, a static term such as `+5` gets its own lane: its cell on its step, then a line down to the Result row, where it shows again beside the dice. A roll whose only step is a term now has a Result row too.

- [#1420](https://github.com/RANDSUM/randsum/pull/1420) [`f437e31`](https://github.com/RANDSUM/randsum/commit/f437e31fda9799ff0328fbf7782010b8f5b52ee5) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The roll steps' Lanes layout labels its last row with the pool's total (`= 23`) instead of "Result". `timeline()` now carries the pool's `total`.

- [#1419](https://github.com/RANDSUM/randsum/pull/1419) [`5301392`](https://github.com/RANDSUM/randsum/commit/5301392feaf465d6b00fb0f7d35137bf05ab3360) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Add `@randsum/ui/timeline`: `timeline()`, the model behind the roll steps' Lanes layout (each die's path from the initial roll through every step to the result), for renderers that draw it without the elements.

- [#1421](https://github.com/RANDSUM/randsum/pull/1421) [`95cc459`](https://github.com/RANDSUM/randsum/commit/95cc4599de30f332c44c676ed5f5b67d740d659a) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `timeline()` rows name the modifier behind each step (`modifier: 'drop'`), so a renderer can mark a step by its notation.
- Updated dependencies [[`66edbb8`](https://github.com/RANDSUM/randsum/commit/66edbb8c47bfc1205e5fa53317fceb4f44c8a96d), [`b869d63`](https://github.com/RANDSUM/randsum/commit/b869d63138ecf630f11b033d78d20672fad34503), [`6b7eb2a`](https://github.com/RANDSUM/randsum/commit/6b7eb2a40cc34df09b51b5d0766a2f088220ef62), [`10ed309`](https://github.com/RANDSUM/randsum/commit/10ed309ff230783be2a7056fb31beaa7c4ef8884), [`9970774`](https://github.com/RANDSUM/randsum/commit/99707741acf53ed87eb3190dcb5479f63df28505), [`bbe38ff`](https://github.com/RANDSUM/randsum/commit/bbe38ffe42255602e1dd480acae592a9871fb408), [`8e0f7bc`](https://github.com/RANDSUM/randsum/commit/8e0f7bcbce80ea503fed188d3bbb093070eacb9c), [`8a382dd`](https://github.com/RANDSUM/randsum/commit/8a382ddf10d38a6c2fcbe35fdb7c7cbc580858a6), [`8e0f7bc`](https://github.com/RANDSUM/randsum/commit/8e0f7bcbce80ea503fed188d3bbb093070eacb9c), [`4156d14`](https://github.com/RANDSUM/randsum/commit/4156d1485f8a5f824355f89c8d44fa3eeedaa728), [`8a382dd`](https://github.com/RANDSUM/randsum/commit/8a382ddf10d38a6c2fcbe35fdb7c7cbc580858a6), [`98a2f50`](https://github.com/RANDSUM/randsum/commit/98a2f5008fcaeeacbfa309dade694d0c4bb838ac), [`aeaeb4d`](https://github.com/RANDSUM/randsum/commit/aeaeb4d5365a5a154764f8bc0f3cb04723a9e91f), [`03f4193`](https://github.com/RANDSUM/randsum/commit/03f4193fb78c5655b892847eb9c93d119cf6eff5), [`0280991`](https://github.com/RANDSUM/randsum/commit/028099121181b193c369c2507fe9670ece43606f), [`d03bfdb`](https://github.com/RANDSUM/randsum/commit/d03bfdb88ae5a3c1fb30819d062f8dc85bfdd7cd), [`bdcfb85`](https://github.com/RANDSUM/randsum/commit/bdcfb85b9e8dea2ef871f074fdb7d65d07814eb6)]:
  - @randsum/roller@5.0.0
