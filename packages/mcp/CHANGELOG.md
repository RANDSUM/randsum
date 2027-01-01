# @randsum/mcp

## 12.0.0

No changes in this release.

## 11.0.0

### Major Changes

- [#1564](https://github.com/RANDSUM/randsum/pull/1564) [`a38edb9`](https://github.com/RANDSUM/randsum/commit/a38edb90e8e0615133882096a6d78d62f2889737) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The `roll` tool's `total`, and each pool's `total`, are `null` for dice with words on their faces (`2d{fire,ice}`), which have no total; the output schema says so. A Salvage Union table fetch that hangs now times out and is retried on the next roll. Node.js 20 or later is required.

## 10.2.0

### Minor Changes

- [#1563](https://github.com/RANDSUM/randsum/pull/1563) [`9b4d771`](https://github.com/RANDSUM/randsum/commit/9b4d77194cd39a382d683c5d4ce7d8b677d458a1) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roller now claims RDN 0.15.0 and reads more of other dice tools' spellings, each the same as an RDN modifier: `ro` and `ro<3` (reroll once), `pl`/`ph` (drop lowest and highest), `p<3` (drop matching dice), `e6` (explode), `ra6` (explode at most one new die), `mi2`/`ma5` (cap), a bare `s` (sort ascending), `!>4`, `!!=6` and `!p>=5` (explode, compound and penetrate on a condition), and a bare condition such as `4d6>=4` or `{4d6,3d8}>=10` (count). `4d6ro` and `4d6sx`, errors before, now roll. Errors added: `1d6e7` and the other explosion spellings on a face the die doesn't have, and a bare condition straight after an explosion without braces (`4d6!o>4`), which could mean either.

- [#1560](https://github.com/RANDSUM/randsum/pull/1560) [`7690a17`](https://github.com/RANDSUM/randsum/commit/7690a179c9f7231d1e8ae00adc5e3a4e1d88fe69) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `createSeededRandom` (and the MCP `roll` tool's `seed`) now gives unrelated rolls for nearby seeds. It was a bare linear congruential generator, so seeds 0 to 19 all rolled a 2 on `1d6`, and consecutive seeds gave almost the same dice. It now mixes the seed with SplitMix32 into sfc32 and returns 53 random bits per number. The same seed still always gives the same rolls, but not the rolls it gave before this release: a seed stored or shared before it rolls different dice now.

### Patch Changes

- [#1562](https://github.com/RANDSUM/randsum/pull/1562) [`710a45c`](https://github.com/RANDSUM/randsum/commit/710a45cb067551241dc1409975d9cd308c19ea9e) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roller now claims RDN 0.14.0 Level 4 (Full) with the Records, Descriptions and Seeded profiles. The shared conformance suite checks that a seed reproduces its roll and that the dice are statistically fair, both seeded and unseeded. The lexicon moves to 0.14.0. No notation or result changes.

## 10.1.0

### Minor Changes

- [#1554](https://github.com/RANDSUM/randsum/pull/1554) [`33c5eb4`](https://github.com/RANDSUM/randsum/commit/33c5eb4a59a758d2d5e1d3526ab136e0c6f64330) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Every roll step now describes itself in one plain sentence, the wording RDN's Descriptions profile will standardise: "Drop the lowest die", "Reroll dice showing less than 3, at most 1 die", "Count dice showing 7 or more", "Roll 4 Fate dice". Dice that a step selects read "showing N", "N or more", "more than N", "N or less" or "less than N". A pool group's steps name members ("Keep the highest member"). Only the text changes; the shape of `roll()`'s output does not.

### Patch Changes

- [#1556](https://github.com/RANDSUM/randsum/pull/1556) [`41a0040`](https://github.com/RANDSUM/randsum/commit/41a0040a1db70a58711989face335ed2a77e83bf) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roller now claims RDN 0.13.0 Level 4 (Full) with the Records and Descriptions profiles: every step of a roll record carries the spec's canonical sentence for it (Table 10.3), checked by the shared conformance suite. The lexicon moves to 0.13.0; no notation or result changes.

- [#1557](https://github.com/RANDSUM/randsum/pull/1557) [`6b4bfb6`](https://github.com/RANDSUM/randsum/commit/6b4bfb63b4363b3f9d4688abbd0f39d1b05d4755) Thanks [@alxjrvs](https://github.com/alxjrvs)! - A condition operator written more than once, as in `4d6D{>=3,>=5}`, now keeps its widest bound in the roll's description, its options object and its canonical notation (`Drop dice showing 3 or more`, `4d6D{>=3}`), matching the dice it actually drops. Before, the last one written was shown, so `4d6D{>=3,>=5}` read "5 or more" and validated to `4d6D{>=5}`. Rolled results do not change.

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

- [#1552](https://github.com/RANDSUM/randsum/pull/1552) [`3cb17b6`](https://github.com/RANDSUM/randsum/commit/3cb17b62c5a9c386ed148db47077a8fbff143728) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roller now follows RDN 0.12.0 and passes it at Level 4 with the new Records profile: the roll records it already gives match the spec's roll record for every conformance vector. No change to `roll()` or its output.

## 5.0.0

### Major Changes

- [#1543](https://github.com/RANDSUM/randsum/pull/1543) [`afc38d7`](https://github.com/RANDSUM/randsum/commit/afc38d7f158e68d8254729a4f9b1d5d6a7f0a1a6) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RANDSUM moves to RDN 0.11.0: arithmetic follows the usual precedence, and the notation gains parentheses, pool groups, coins and five modifiers, so rolls written for Foundry VTT read as they do there.
  
  **Breaking: precedence.** `*`, `//` and `%` now bind tighter than `+` and `-`: `2d6+3*2` is the sum plus 6 (it was (sum + 3) × 2), and `1d6-7//2` is 1 - 3. Write `(2d6+3)*2` for the old meaning. `**` still multiplies everything before it, so `2d6+3**2` is unchanged. An operator may now repeat (`2d6*2*3`, `2d6+1*2+3`), and `notationToOptions` folds a die expression's arithmetic into one constant (`1d20+5-2` gives `{ plus: 3 }`). An options object's arithmetic keys still run in key order.
  
  **New notation.** Parentheses and a leading operand (`(1d8+4)*2`, `2*1d6`, `-(1d6+2)`, `1d6*1d4`); pool groups that keep, drop or count whole rolls (`{4d6,3d8}K`, `{1d20,1d20}kl+5`); coins (`4dc`, with the call `c`/`c0`/`c1`); Explode Once `!o`, Explode Limit `!N`, Subtract Failures `sf{...}`, Deduct Failures `df{...}` and Margin Below `ms{<N}`, with the options keys `explodeOnce`, `explodeLimit`, `subtractFailures`, `deductFailures` and `marginBelow`. Foundry's `xo`, `x5=10`, `sf`, `df` without `cs` and `ms<N` now read as those modifiers instead of being errors. Whitespace may surround an operator, a parenthesis, a brace or a comma (`1d20 + 5`). A divisor that evaluates to 0 (`1d6//(1d2-1)`) throws a `RollError`. When dice combine in a way their sum cannot say (parentheses, a pool group, a die times a die), `validateNotation` adds `expression`, the whole notation without whitespace, since its per-die `notation`, `description` and `options` leave that arithmetic out; the MCP `validate` tool adds it to the description. Notation written from an options object keeps its key-order meaning, with parentheses where needed (`{ plus: 3, multiply: 2 }` is `(1d6+3)*2`).
  
  **Spec.** RDN 0.11.0 states all of this, with vectors 137 to 180 and claim tests for every new claim; vectors 67, 70, 81, 100, 115 to 118 and 123 changed. 0.10.0 stays published. `rdn-conformance` runs the 0.11.0 vectors and claims.

### Minor Changes

- [#1543](https://github.com/RANDSUM/randsum/pull/1543) [`afc38d7`](https://github.com/RANDSUM/randsum/commit/afc38d7f158e68d8254729a4f9b1d5d6a7f0a1a6) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `roll()` now tells its random source which die each draw is for: a `randomFn` receives a `RandomDie` (`{ sides, faces? }`, with `faces` on a Fate or zero-bias die). A random function that takes no argument works as before. `createReplayRandom(values)` on `@randsum/roller/random` builds on it: it replays known die values in the order drawn, whatever die each is for, so one queue serves `1d20+4dF`.
  
  `U` now fails at once when an explosion has grown the pool past the die's size, instead of drawing rerolls that cannot succeed.

## 4.0.2

### Patch Changes

- [#1539](https://github.com/RANDSUM/randsum/pull/1539) [`f0c4dfd`](https://github.com/RANDSUM/randsum/commit/f0c4dfd3355bb7fa430ff4deef71602ebafe246b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The MIT licence names its copyright holder as "Alex Jarvis and the RANDSUM contributors", as the notation specification does. The licence terms are unchanged.

- [#1541](https://github.com/RANDSUM/randsum/pull/1541) [`0b172af`](https://github.com/RANDSUM/randsum/commit/0b172afbbb1b4a765d7de0cd2193aa3aded3feff) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Notation that ends in a very long run of whitespace no longer overflows the call stack in Node. Trimming now scans in a loop instead of recursing.

## 4.0.1

### Patch Changes

- [#1535](https://github.com/RANDSUM/randsum/pull/1535) [`442a002`](https://github.com/RANDSUM/randsum/commit/442a002ed2cf82b8853fef7bb895788bcfe7b189) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `@randsum/games/daggerheart` exports `announce(saved, input?)`: give it a roll's stored `total` and `result`, with the `difficulty` and `reaction` it was made with, and it returns the same `headline`, `success`, `margin` and `effects` the roll did, so an app can show a saved roll again without rebuilding them. A Daggerheart `modifier` may now be any integer from -100 to 100 (it was -30 to 30), so stacked Slayer Dice fit.

- [#1537](https://github.com/RANDSUM/randsum/pull/1537) [`310d54e`](https://github.com/RANDSUM/randsum/commit/310d54ed475c66b0396952b9f4302fbcacb3bc65) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.10.0 revision 2: a standards review of the specification text. Security Considerations is now its own section (13), with Internationalization Considerations (12), a Copyright Notice and references split into normative and informative. Leftover wording from the old fixed priority order is corrected to written order, the grammar derives vector 112 (`5d10x10cs>=8`) and settles overlapping tokens by longest match, and `dF.1` is stated as required at Level 3. No existing vector's expected result changes.
  
  The revision also tightens what counts as valid notation, and the roller follows it. These used to roll and are now errors:
  
  - **Control characters in labels.** Annotation text (`[fire]`) and Custom Faces labels (`d{a,b}`) can no longer hold a control character (tab included), a line break (including U+2028 and U+2029) or a Unicode noncharacter. `2d6[a\nb]` and `d{a,\tb}` throw; spaces, accented letters, emoji and right-to-left text still work.
  - **Unicode spaces are not whitespace.** Only space, tab, carriage return and line feed are trimmed from the ends of a notation. A byte order mark or a no-break space (`'\uFEFF2d6'`, `'4d6L\u00A0'`) is now an error instead of being silently removed, and `suggestNotationFix` offers the cleaned-up notation.
  - **Ill-formed strings.** A notation string holding a lone UTF-16 surrogate is rejected.
  - **A bound on the whole roll.** One `roll()` call may ask for at most 1,000,000 dice across its arguments, pools and repeats (`10000d6x100` is the most), and `validateNotation` reports a notation over it as invalid. A roll whose explosions, rerolls or geometric dice would draw more than 1,000,000 random values throws a `RollError`.
  
  The vectors file gains error vectors 127 to 136 for these rules.
  
  The `rdn-conformance` runner now reads adapter responses line by line on line feeds only, so an adapter that writes U+2028 or U+2029 unescaped (which JSON allows) stays in step under Bun.

## 4.0.0

### Major Changes

- [#1530](https://github.com/RANDSUM/randsum/pull/1530) [`b380779`](https://github.com/RANDSUM/randsum/commit/b38077956bd60dd434f99617f4f1332d53639f40) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Modifiers now run in the order you write them, the way Foundry VTT and most dice tools apply them, and RANDSUM reads Foundry's dice notation as written. The notation spec moves to RDN 0.10.0.
  
  **Breaking: written order.** `4d6L!` drops the lowest die and then explodes; `4d6!L` explodes and then drops. `2d6+3*2` is (sum + 3) × 2. Every modifier on the dice still runs before any modifier on the total, and arithmetic (`+`, `-`, `*`, `//`, `%`, `**`) must be written last, as Foundry requires: `4d6L+2` rolls, and `4d6+2L` is now an error. An options object's modifiers run in its key order, with the same rule: `{ drop: { lowest: 1 }, explode: true }` drops first. `**` now runs where it is written, like `*`. Notation that would not roll as written is now an error too: a modifier written twice with another between (`4d6!L!`, `2d6+1*2+3`), and a drop by condition after a drop by position (`4d6HD{>5}`; write `4d6D{>5}H`). A wild die written after a drop or keep (`5d6LW`; write `5d6WL`) is an error too, since the drop could remove it. A Keep followed by a Drop that would leave no dice, such as `2d20K1H`, now throws when rolled. An options object that lists a total modifier before `count`, such as `{ plus: 2, count: { greaterThan: 3 } }`, now throws a `ModifierError`, since the count would replace it: put `count` first. It also throws when a negative `plus` and a `minus` are not next to each other (`{ plus: -2, multiply: 2, minus: 1 }`), because notation could only write that as a split repeat: merge them into one `plus`, or keep them together. The `@randsum/ui` roller keys place each modifier where it rolls as written: a count before the total modifiers, a drop beside the drops already there; a key that would make the notation stop rolling does nothing. The `description` and `notation` of a roll list the modifiers in the order they run.
  
  **Foundry VTT spellings.** `kh` keeps the highest dice, so `2d20kh1` rolls advantage; it used to keep the lowest. Foundry's `d`, `dl`, `dh`, `r`, `rr`, `x`, `min`, `max`, `cs`, `cf`, `df`, `even`, `odd` and `ms` read as the RANDSUM modifiers that do the same thing, and a roll's notation shows the RANDSUM form. Foundry modifiers RANDSUM has no equivalent for (`xo`, `x5=10`, `sf`) are an error. A trailing `xN` is still the repeat operator; an `xN` with more notation after it is Foundry's explode on N. A brace-less `R` is Foundry's reroll once (`4d6R<3`); RANDSUM's recursive reroll still takes braces (`4d6R{<3}`).
  
  **Spec.** RDN 0.10.0 states written order (Section 6.3) and the Foundry spellings (Section 8.9), with vectors 108 to 126; 0.9.0 stays published. `rdn-conformance` runs the 0.10.0 vectors.

## 3.1.0

### Minor Changes

- [#1514](https://github.com/RANDSUM/randsum/pull/1514) [`26169c1`](https://github.com/RANDSUM/randsum/commit/26169c1077d571ce61ef9a1778c8cf6b6bb03ecb) Thanks [@alxjrvs](https://github.com/alxjrvs)! - - Rolls are limited to 1,000 dice, 100 pools, 10,000 sides and 10,000 random draws, and `validate` reports notation over the first three as not valid.
  - Salvage Union table names match whatever their capitals, and an unknown name comes back with the closest ones.
  - Unexpected failures are logged to stderr. Mistakes in the input are not.
  - `@randsum/mcp/remote` exports `errorCode` and `isCallerError`.
  - The roll card uses Lit's production build, and results are sent as compact JSON.

- [#1519](https://github.com/RANDSUM/randsum/pull/1519) [`59a2ccc`](https://github.com/RANDSUM/randsum/commit/59a2ccc7de59e25ff87c8c96bed0a8389a4da064) Thanks [@alxjrvs](https://github.com/alxjrvs)! - - Dice with words on their faces, such as `2d{fire,ice}`, say what they show. The MCP `roll` tool adds `faces` to the pool, the roller and the roll card show the words in place of a total that means nothing, and `wordFaces(record)` in `@randsum/roller/results` returns them.
  - `optionsToNotation` writes a `sides` array as a custom die: `{ sides: [2, 3, 5] }` is `1d{2,3,5}`, where it was `1d3`. A face that notation cannot hold, such as one with a comma, throws a `NotationParseError`.
  - `suggestNotationFix` returns only valid notation that keeps every part of the roll, or `undefined`. It now reads spellings from other dice tools: `4d6dl1` becomes `4d6L`, `4d6r<2` becomes `4d6R{<2}`, `5d10>=7` becomes `5d10S{7}`.
  - `@randsum/mcp/remote` exports `faultRecord`, an unexpected error's name, message and stack as an object for a log.

### Patch Changes

- [#1516](https://github.com/RANDSUM/randsum/pull/1516) [`eec4683`](https://github.com/RANDSUM/randsum/commit/eec4683318ab8cb092b7ba1bb1783ea7b803b173) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `require()` works, from Node 20.19 and in bundlers. The packages are still ESM only; their exports no longer hide behind the `import` condition.

- [#1509](https://github.com/RANDSUM/randsum/pull/1509) [`4bcad15`](https://github.com/RANDSUM/randsum/commit/4bcad151df233eb80a7abe529409ea48bf371ded) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roll steps always show their whole label. On narrow screens, and for large pools at any width, the labels shrank to unexplained dots; now the label column keeps its width and a wide pool scrolls.

- [#1520](https://github.com/RANDSUM/randsum/pull/1520) [`82e5bf1`](https://github.com/RANDSUM/randsum/commit/82e5bf1fd0cca07cadbc2afd6c4422449d286e6c) Thanks [@alxjrvs](https://github.com/alxjrvs)! - - The notation field drops the spaces people write around `+` and `-`, so `d20 + 5` rolls. Any other stray space is named in words.
  - `quiet` on `<randsum-roller>` and its React, Vue, Svelte and Astro forms: results and hints change without being read out, for a page that rolls by itself.

## 3.0.0

### Major Changes

- [#1458](https://github.com/RANDSUM/randsum/pull/1458) [`68ef7f6`](https://github.com/RANDSUM/randsum/commit/68ef7f62447299eb8537090e1fdf2baf3d65317b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Salvage Union's tables now come from salvageunion.io instead of a copy baked into RANDSUM (the copy had fallen 36 tables behind).
  
  - `@randsum/games/salvageunion`: `roll({ tableName, tables })` takes the table list. New `TABLES_URL`, `loadTables(fetchImpl?)` (fetches the list) and `tableNames(tables)`; `ROLL_TABLE_ENTRIES`, `VALID_TABLE_NAMES` and the bare-string `roll('Core Mechanic')` form are gone.
  - Any `remoteTableLookup` spec now generates the same shape: no data is fetched or embedded at codegen, and `generateCode(spec)` takes no options (`GenerateCodeOptions` is gone).
  - `@randsum/mcp`: `roll_game` for Salvage Union reads the tables from salvageunion.io, cached for an hour, so `rollGame` and `rollGameWithRecords` (and `@randsum/mcp/remote`'s `rollGame`) are now async, and `roll_game` is marked `openWorldHint: true`.

## 2.1.2

### Patch Changes

- [#1452](https://github.com/RANDSUM/randsum/pull/1452) [`afd804b`](https://github.com/RANDSUM/randsum/commit/afd804b80b909fd918a20bf1a69deb8e23c50bbd) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Game rolls finish the job. Every game `roll()` takes `options?: { randomFn }` as its last argument, passed to every die it throws, so seeded rolls and deterministic tests need no mocks. Specs gain an `announce` block (headline per result, effects on named resources, success and margin against a target input), and Daggerheart uses it: `difficulty` and `reaction` inputs, and `headline`, `success`, `margin` and `effects` on the result. New exported types: `GameRollOptions`, `GameRollAnnouncement`.

- [#1453](https://github.com/RANDSUM/randsum/pull/1453) [`b1439af`](https://github.com/RANDSUM/randsum/commit/b1439af1a8b1ee2cbea85b3f446abe11abd5d111) Thanks [@alxjrvs](https://github.com/alxjrvs)! - New `@randsum/games/tables` subpath: `rollTable` rolls on a table the caller owns (range keys like `'11-19'`, sparse tables that land on no row, summed dice such as 3d12), `rollColumnsTable` rolls a two-roll column table, and `findRow` and `rowBounds` read rows. Each takes `randomFn`.

- [#1455](https://github.com/RANDSUM/randsum/pull/1455) [`73cf0c6`](https://github.com/RANDSUM/randsum/commit/73cf0c6f1563413d7abc47331c9744ebc4299b6e) Thanks [@alxjrvs](https://github.com/alxjrvs)! - New `@randsum/roller/results` subpath: `removedDice(record)` lists the dice a modifier took away, `diceMaximum(result)` is the most a roll's dice could show (for critical damage), and `exceedsLimits(notation, { maxDice, maxSides, maxLength })` says why a notation is too large for a public surface.

- [#1456](https://github.com/RANDSUM/randsum/pull/1456) [`323c264`](https://github.com/RANDSUM/randsum/commit/323c26426b5d7fad3af4e1805d653a383698cf36) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Add `@randsum/ui/lanes-text` (the Lanes layout as monospace text, moved from the Discord bot) and `@randsum/ui/game-roll` (`describeGameRoll`, a game roll's title, headline and effects in words). The MCP card shows a game's headline and effects when the roll announces them.

## 2.1.1

### Patch Changes

- [#1445](https://github.com/RANDSUM/randsum/pull/1445) [`d36d665`](https://github.com/RANDSUM/randsum/commit/d36d6652f2312296230b1cd57fc07b602667afe0) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Point the npm homepage of roller, games and ui at their live docs pages: roller and games linked to pages that 404, and ui linked to GitHub instead of randsum.dev/ui. mcp is released alongside the engine.

## 2.1.0

### Minor Changes

- [#1411](https://github.com/RANDSUM/randsum/pull/1411) [`bbe38ff`](https://github.com/RANDSUM/randsum/commit/bbe38ffe42255602e1dd480acae592a9871fb408) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Explosion chains: the explode, compound, penetrate, explode-sequence and wild-die logs carry `explosions`, each die that exploded and the dice its chain rolled (and, for a compounding die, what it became), and `traceRoll` passes them to its steps. The roll steps in `@randsum/ui` (every roller size, the MCP App card and the native components) draw each chain as the die, then an arrow to each die it rolled.

- [#1365](https://github.com/RANDSUM/randsum/pull/1365) [`8e0f7bc`](https://github.com/RANDSUM/randsum/commit/8e0f7bcbce80ea503fed188d3bbb093070eacb9c) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Explosions chain, and `ro{..}` rerolls every matching die once.
  
  - `!` now explodes again when a new die also triggers, up to 1000 new dice per
    die, as Roll20, Foundry and most dice tools do. It used to stop after one wave.
  - Bare `!!` and `!p` (and `!!{..}`, `!p{..}`) keep adding while the added roll
    triggers, up to 1000 rolls, instead of adding one roll. `!!N` and `!pN` still
    stop at N.
  - `!p` subtracts 1 from each added roll with no floor, so an added 1 adds
    nothing (Hackmaster). It used to add at least 1.
  - `ro{..}` rerolls each matching die once and keeps the new result. It used to
    reroll only the first matching die, and keep rerolling it while it matched.
    The options form is `reroll: { ..., once: true }`; `max: 1` keeps its meaning
    of "at most one die rerolled".

- [#1406](https://github.com/RANDSUM/randsum/pull/1406) [`1509886`](https://github.com/RANDSUM/randsum/commit/1509886c13df85a0baeca50433eb803cfe8928ca) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The MCP server's `roll` and `roll_game` tools now come with an MCP App: in Claude and any other host that supports MCP Apps, a roll shows as a card with the total, every step of the dice and a Roll again button, themed to the host.
  
  - **`@randsum/ui/mcp-app`**: `<randsum-mcp-app>`, which speaks the MCP Apps protocol to its host, shows the server's roll in the readout and asks the host to call the tool again for a reroll. It never rolls on its own.
  - **`@randsum/ui/mcp-app-page`**: the element as one self-contained HTML page, exported as a string.
  - **`@randsum/mcp`**: serves that page as the `ui://randsum/roll.html` resource and points `roll` and `roll_game` at it. Each roll's records travel in the result's `_meta` for the card; the structured result and text are unchanged.

- [#1304](https://github.com/RANDSUM/randsum/pull/1304) [`8a382dd`](https://github.com/RANDSUM/randsum/commit/8a382ddf10d38a6c2fcbe35fdb7c7cbc580858a6) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The `roll`, `validate` and `roll_game` tools now declare an output schema, so
  clients can rely on the shape of `structuredContent`. When a tool fails with a
  RANDSUM error, the result carries a second text block with the error `code`, and
  the `position` in the notation when there is one.

- [#1342](https://github.com/RANDSUM/randsum/pull/1342) [`89aaad5`](https://github.com/RANDSUM/randsum/commit/89aaad52411a2a640ad486cfb98729d449c6e508) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Add a `@randsum/mcp/remote` export: `handleMcpRequest(request)` answers an MCP
  Streamable HTTP request statelessly with JSON, for hosting the server on a
  Worker or any Fetch-API runtime, alongside the tool handlers it wraps. The
  `randsum-mcp` stdio bin is unchanged. The same server is now hosted at
  `https://api.randsum.dev/mcp`.
  
  The package now declares `exports`, and the root `@randsum/mcp` is not one of
  them: importing it only ever started a stdio server on the importing process.
  Run the server through the `randsum-mcp` bin (`npx @randsum/mcp`) as before.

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

- [#1239](https://github.com/RANDSUM/randsum/pull/1239) [`78a8671`](https://github.com/RANDSUM/randsum/commit/78a8671c935700df31e3acec1549456790675a2e) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Raise the Blades in the Dark pool ceiling from 6 to 10.
  
  A Blades action roll routinely exceeds six dice at the table: an action rating
  of 3 plus two assists, a push, and a Devil's bargain is a legal ten-dice pool.
  The spec capped `rating` at 6, so those rolls threw a validation error instead
  of rolling.
  
  The zero-dice description also said "desperate", which named the wrong thing —
  Desperate is a *position* in Blades, and you can roll zero dice from any
  position. It now describes what the branch actually does: roll two, take the
  worst.

- [#1351](https://github.com/RANDSUM/randsum/pull/1351) [`b869d63`](https://github.com/RANDSUM/randsum/commit/b869d63138ecf630f11b033d78d20672fad34503) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Cap (`C{..}`) now logs each clamped die as a one-for-one replacement in `modifierLogs[].replacements`, like reroll, unique and replace, so `traceRoll` shows `8 → 7` instead of a removed die beside an added one.

- [#1410](https://github.com/RANDSUM/randsum/pull/1410) [`6b7eb2a`](https://github.com/RANDSUM/randsum/commit/6b7eb2a40cc34df09b51b5d0766a2f088220ef62) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Descriptions list each step in the order the roll applies it. Drop now reads conditions, then lowest, then highest (`4d6HL` renders as `4d6LH`), and Cap reads upper bounds before lower bounds, so the description matches the roll steps.

- [#1417](https://github.com/RANDSUM/randsum/pull/1417) [`b9f0dc8`](https://github.com/RANDSUM/randsum/commit/b9f0dc89064de072222ec09bfb35e595c14b078e) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roll steps follow each die. `<randsum-readout>` and `<randsum-roll-steps>` (and the React, Vue, Svelte and native components) take a `layout`: `lanes` (the default; Max and the MCP App card) gives each die a column that carries it down until a step changes it, with explosions branching into new lanes and a Result row; `stacks` (Compact and Mini) keeps one row of the final dice with what each changed die was stacked above it. Step names and pips take their modifier's ink through new `--rsui-ink-*` tokens (`--rsui-line` for the lanes), plus and minus show as green and red cells, and the native theme gains the same colours.

- [#1388](https://github.com/RANDSUM/randsum/pull/1388) [`10ed309`](https://github.com/RANDSUM/randsum/commit/10ed309ff230783be2a7056fb31beaa7c4ef8884) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Correct documentation and descriptions found in a doc accuracy audit. Geometric dice (`gN`) now describe themselves as rolling again on each maximum face and summing every roll, which is what they do, instead of "roll until 1". The `!i` and `!r` modifier docs list the right size sequences, the reroll docs say `max` caps how many dice are rerolled, the games README and schema descriptions match the current API, and the UI README and roller header describe the current mini and compact layouts.

- [#1347](https://github.com/RANDSUM/randsum/pull/1347) [`9970774`](https://github.com/RANDSUM/randsum/commit/99707741acf53ed87eb3190dcb5479f63df28505) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Parse `!R{...}` and `!ro{...}` as Explode followed by Reroll instead of rejecting them as a malformed Reduction (`!r`). `4d6!R{<3}` now explodes and rerolls results under 3.

- [#1303](https://github.com/RANDSUM/randsum/pull/1303) [`5081273`](https://github.com/RANDSUM/randsum/commit/5081273406944d17a3f6cab1f9636630dc8890c8) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Each game subpath now exports `inputs`, the spec's input declarations
  (type, minimum, maximum, default, enum, optional, description) as a const
  object, so a consumer can build a form or schema from the same ranges `roll()`
  validates against:
  
  ```ts
  import { inputs } from '@randsum/games/blades'
  inputs.rating.maximum // 10
  ```
  
  The MCP `roll_game` tool now builds its `params` schema from those exports.
  Clients see one object schema per game with integer types, bounds, enums and
  the spec's descriptions, and `params` is checked against the chosen game. The
  old hand-written schema said the Blades rating was 0-4 (the spec allows 0-10),
  described the 5e `crit` flag as doubling dice (it checks for natural 1 and 20),
  and accepted fractional or unbounded numbers for `modifier` and `stat`.

- [#1301](https://github.com/RANDSUM/randsum/pull/1301) [`972a361`](https://github.com/RANDSUM/randsum/commit/972a3610348bbbff1cb567319a08e4bb363a6150) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Fix the root entry so `import { AVAILABLE_GAMES, SchemaError } from '@randsum/games'` loads.
  
  In 4.0.0, `dist/index.js` re-exported two bindings it never declared, so the
  import threw at module load in Node and Bun. The cause was the same bunup
  self-DCE bug that ADR-018 records for `@randsum/roller`: with `sideEffects:
  false` in the package manifest, the build strips exported consts from shared
  chunks. The package now builds with `sideEffects: true` and flips it to `false`
  only in the published manifest, so consumers keep tree-shaking. The game
  subpaths and `./schema` were not affected.

- [#1391](https://github.com/RANDSUM/randsum/pull/1391) [`66edbb8`](https://github.com/RANDSUM/randsum/commit/66edbb8c47bfc1205e5fa53317fceb4f44c8a96d) Thanks [@alxjrvs](https://github.com/alxjrvs)! - 5.0.0 starts a fresh release line for `@randsum/roller` and `@randsum/games` (linked), with no compatibility aliases carried over.
  
  Rename the `ValidationError` type exported from `@randsum/games/schema` to `SpecValidationIssue`, with no alias. It is the `{ path, message }` item of `validateSpec`'s `errors`, and its old name collided with `@randsum/roller`'s `ValidationError` error class.
  
  Migration: replace `import type { ValidationError } from '@randsum/games/schema'` with `import type { SpecValidationIssue } from '@randsum/games/schema'`.

- [#1345](https://github.com/RANDSUM/randsum/pull/1345) [`bdcfb85`](https://github.com/RANDSUM/randsum/commit/bdcfb85b9e8dea2ef871f074fdb7d65d07814eb6) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Tell agents how to use the server: send server `instructions`, mark every tool read-only and closed-world with MCP tool annotations (`validate` is also idempotent), and say in each tool description when to call it.

- [#1412](https://github.com/RANDSUM/randsum/pull/1412) [`e519236`](https://github.com/RANDSUM/randsum/commit/e51923657f80485d9c2f72b31ac7c8d4405d0cff) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The server's PNG icon is now the current RANDSUM pip R mark (`randsum.dev/brand/randsum-mark.png`) instead of the older avatar, so clients that pick the raster icon show the same logo as the SVG.

- [#1407](https://github.com/RANDSUM/randsum/pull/1407) [`f58784a`](https://github.com/RANDSUM/randsum/commit/f58784a9490600d79b969b0bb351345129eae17a) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `roll` and `roll_game` results now include `initialRolls`, every die as first rolled before modifiers, so a model reading the result sees the dice that were dropped as well as the ones that count. The server instructions also say plainly to roll through the tools, never with code.

- [#1299](https://github.com/RANDSUM/randsum/pull/1299) [`685fdc2`](https://github.com/RANDSUM/randsum/commit/685fdc280803d6c743cde6b0f8b93b3b5d54a5a4) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Bump `@modelcontextprotocol/sdk` from 1.30.0 to 1.31.0, which clears the
  high-severity advisory `bun audit` reports against 1.30.0.

- [#1339](https://github.com/RANDSUM/randsum/pull/1339) [`4156d14`](https://github.com/RANDSUM/randsum/commit/4156d1485f8a5f824355f89c8d44fa3eeedaa728) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Update `@modelcontextprotocol/sdk` to 1.32.2 and `zod` to 4.6.7, which fix
  published security advisories in both.

- [#1394](https://github.com/RANDSUM/randsum/pull/1394) [`9bdb3e3`](https://github.com/RANDSUM/randsum/commit/9bdb3e3040e6d70126734b61a6c78ee08388a0b2) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The server now reports a `title` (RANDSUM), `websiteUrl` and `icons` (the RANDSUM pip R mark) in its server info, so MCP clients show the RANDSUM logo.

- [#1304](https://github.com/RANDSUM/randsum/pull/1304) [`8a382dd`](https://github.com/RANDSUM/randsum/commit/8a382ddf10d38a6c2fcbe35fdb7c7cbc580858a6) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Notation and descriptions built from options now list modifiers in the order
  they run. Before, they used a separate hand-kept order that put drop and keep
  before replace, reroll and the explosions, and count after the arithmetic. For
  example, `roll('4d6L!').rolls[0].notation` is now `'4d6!L'`, and
  `validateNotation('4d6LR{1}+3').notation[0]` is `'4d6R{1}L+3'`. The dice roll
  the same way: modifiers have always run in priority order, whatever order the
  notation lists them in.

- [#1365](https://github.com/RANDSUM/randsum/pull/1365) [`8e0f7bc`](https://github.com/RANDSUM/randsum/commit/8e0f7bcbce80ea503fed188d3bbb093070eacb9c) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Reject notation the parser used to read only part of.
  
  The notation spec forbids silently discarding any part of the input, but a few
  forms parsed with one token thrown away: a repeated single-value modifier
  (`2d6*2*3` multiplied by 2 only, `4d6V{1=6}V{2=6}` ignored the second replace),
  a second annotation, a compound or penetrate depth written beside a condition
  (`4d6!!2{>4}` dropped the 2), a zero-sided die in an explode sequence
  (`2d6!s{0}`), and an empty custom face (`2d{a,}`). Each now throws a positioned
  parse error. Repeats that add up still work: `+2+3`, `-1-1`, `ms{5}ms{2}`, `LL`
  and `HH`, and a flag written twice (`4d6!L!`).

- [#1339](https://github.com/RANDSUM/randsum/pull/1339) [`4156d14`](https://github.com/RANDSUM/randsum/commit/4156d1485f8a5f824355f89c8d44fa3eeedaa728) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Recolour notation docs by spec category. Every `NotationDoc` in the `./docs` subpath now takes its `color` and `colorLight` from its category family (Filter, Generate/Accumulate, Substitute/Map, Clamp, Reinterpret, Scale, and a neutral for Order, Dispatch and Special), and dice (`xDN`, `d%`, `dF` and the other special dice) are plain ink. The shape of the data is unchanged; only the hex values moved.

- [#1373](https://github.com/RANDSUM/randsum/pull/1373) [`d6c00e9`](https://github.com/RANDSUM/randsum/commit/d6c00e9304ff6b16248647721dc88bc1396f7d05) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The spec's home is https://notation.randsum.dev/. The runner's badge Markdown, the vectors' `$id` and `$schema`, and the package homepage point there, and the MCP tool descriptions link the spec at its new address. The old randsum.dev URLs redirect.

- [#1304](https://github.com/RANDSUM/randsum/pull/1304) [`8a382dd`](https://github.com/RANDSUM/randsum/commit/8a382ddf10d38a6c2fcbe35fdb7c7cbc580858a6) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The lexer is now the only notation parser. The old regex parser that still
  built options for every standard pool is gone, and `roll()` parses each
  notation string once instead of three times.
  
  - `notationToOptions` throws `NotationParseError`, with `context.position`, on
    invalid notation. It used to return made-up options for input it could not
    parse. For example, `notationToOptions('0d0')` returned a zero-sided pool that
    only failed later inside `roll()`. Check with `isDiceNotation` first if you
    need to branch.
  - A trailing repeat followed by whitespace now repeats: `'4d6x3 '` gives three
    pools, as `'4d6x3'` does. Before, the `x3` was silently dropped.
  - `validateNotation` no longer throws on `g0`, `z0` and `DD0`, which
    `isDiceNotation` accepts. It returns a result for them like any other
    notation.
  - The repeat-depth error now quotes the whole notation, not the inner segment
    where the limit was hit.
  - Keep-middle now adds to an `L`/`H` drop instead of overwriting it: `5d6KmL`
    and `5d6LKm` both drop the two lowest and the highest. `6d6KKm` keeps both
    the highest and the middle, where keep-middle used to win. Other repeated
    modifiers are unchanged: `V`, `C`, `U`, `!{..}`, `*`, `//` and `%` still keep
    only their first occurrence (`4d6V{1=6}V{2=5}` replaces only 1s).

- [#1414](https://github.com/RANDSUM/randsum/pull/1414) [`05ec9b7`](https://github.com/RANDSUM/randsum/commit/05ec9b7b69b283ee7d912e339a9b95acf3d0be01) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Labelled dice show their label in roll results.
  
  - **Games label their pools.** Each named dice pool and conditional pool in a game spec now rolls with its name as the record's `label`, so Daggerheart's records read `Hope`, `Fear`, and `Advantage` or `Disadvantage`.
  - **The roll steps name a pool by its label.** In a multi-pool roll, a pool with a label (from a game, or `[fire]` in notation) shows the label in plain text where it showed the notation; a pool without one keeps its notation in code. The same goes for the native components and the MCP App card, whose title for a game roll now reads `Hope + Fear`.

- [#1399](https://github.com/RANDSUM/randsum/pull/1399) [`98a2f50`](https://github.com/RANDSUM/randsum/commit/98a2f5008fcaeeacbfa309dade694d0c4bb838ac) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Internal: the notation lexer's positioned units are now called lexemes (`lexemeKey` on modifier schemas). The public `tokenize` API and its `Token` types are unchanged.

- [#1430](https://github.com/RANDSUM/randsum/pull/1430) [`aeaeb4d`](https://github.com/RANDSUM/randsum/commit/aeaeb4d5365a5a154764f8bc0f3cb04723a9e91f) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.9.0 revision 6, and the roller brought into line with it.
  
  An audit of the notation spec against its grammar, vectors and the roller found places where the roller dropped part of a notation without a word, or disagreed with the text. The roller now does what the spec says:
  
  - **Drop keeps pool order.** `4d6L` on [6, 1, 3, 2] gives [6, 3, 2], as `4d6K3` always did; it used to sort the survivors. Among equal values the earliest die is removed, for `L`, `H`, `K` and `kl` alike.
  - **Rejected instead of half-read:** a count on Reroll Once (`4d6ro{1}2`), a zero Reroll count (`4d6R{1}0`), Keep highest with Keep lowest (`4d6K2kl`), zero or zero-padded sides on special dice (`z0`, `g0`, `DD0`, `z06`), junk in `U{...}` and `!s{...}` (`4d6U{a}`, `4d6!s{4,}`), `KM0`, `K03`, and an operand too large to hold exactly.
  - **Accepted, as the grammar reads:** `4d6!!!` (Compound then Explode), `4d6!sa` (Explode then Sort), a Count modifier in each pool (`2d6S{3}+2d6S{3}`), and reroll low or high (`4d6R{<2,>5}`), which used to throw "Impossible comparison".
  - **Condition lists are alternatives.** An operator written twice keeps the wider bound (`D{>2,>4}` drops everything above 2) instead of the last one written.
  - **Reroll's limit counts dice rerolled**, so `max: 1` with `once` rerolls one die. Its description reads "(up to 2 dice)".
  - **Unique** examines its last allowed reroll before giving up.
  - **Repeats** are limited by their product: `1d6x1000x1000` is rejected.
  - Options with Explode beside Compound, Penetrate or a sequence render notation that reads back (`4d6!!!p!`); they used to throw "Generated notation is invalid".
  
  `@randsum/notation-spec` gains vectors 62 to 105 (several pools, whitespace, conditional Drop and Explode, counts and depths, Wild Die, Inflation and Reduction, negative totals, modifier order against notation order). A response answers several pools as one pool in notation order. The runner now fails an `error` that arrives with a result or with an empty message, and a total on string faces.

- [#1432](https://github.com/RANDSUM/randsum/pull/1432) [`03f4193`](https://github.com/RANDSUM/randsum/commit/03f4193fb78c5655b892847eb9c93d119cf6eff5) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.9.0 revision 7, closing what the revision 6 audit left open.
  
  - `validateNotation().notation` keeps the die and the annotation it was given: `z6` is echoed as `1z6`, `d{a,b}` as `1d{a,b}`, `2d6+3[fire]` with its label. It used to hand back `1d6`, which rolls a different die.
  - A roll whose pool value or total passes `Number.MAX_SAFE_INTEGER` throws `RollError` in place of returning a rounded or infinite number.
  - Count's deduct mode rejects every pair of conditions that would make one value both a success and a failure, such as `#{>=3,<8}`, not only `>=` with `<=`.
  - Cap describes `C{>=5}` as "No Rolls greater than 5", which is what it does.
  - The conformance vectors cover the repeat operator: a vector's `expectedResults` and an adapter's `results` hold the pool and total of each evaluation (vectors 106 and 107).

- [#1302](https://github.com/RANDSUM/randsum/pull/1302) [`0280991`](https://github.com/RANDSUM/randsum/commit/028099121181b193c369c2507fe9670ece43606f) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Modifiers on special dice now roll, and notation that used to pass validation
  and then crash or return a wrong total now behaves the same as its options form.
  
  - `4dF+1`, `d%+5`, `g6+1`, `z6+1`, `3DD6L` and `2d{1,2,3}+1` passed
    `isDiceNotation`, then `roll()` and `validateNotation()` threw an internal
    `Invalid notation "0d0+1"` error. Special dice now carry their modifiers, as
    RDN's `die-core *modifier` grammar requires.
  - An explosion that fires on the maximum face without a condition (`!`, `!!`,
    `!p`, `!s{}`, `!i`, `!r`, `W`) is now a parse error on `dF`, `zN` and
    `d{...}`, whose faces are not 1..N. Before, these crashed. Use a condition
    instead, as in `4dF!{>0}`.
  - A reroll value is checked against the die's own faces, so `z6R{0}`,
    `dF.2R{0}` and `3d{2,4,6}R{6}` roll, and `z6R{9}` throws `ModifierError`.
  - Notation strings now get the same modifier validation as options objects.
    `roll('1d6L')` and `roll('4d6L4')` used to return a total of 0 and
    `roll('3d6K5')` quietly kept all three dice. Each now throws `ModifierError`.
  - `//0` and `%0` are no longer valid notation (the RDN grammar requires a
    positive divisor), and `{ integerDivide: 0 }` or `{ modulo: 0 }` throws
    `ModifierError`. Both used to return a `NaN` total.
  - Game `integer` inputs now reject fractions with the game's own label. For
    example, Daggerheart `{ modifier: 0.5 }` used to return a fractional total.

- [#1418](https://github.com/RANDSUM/randsum/pull/1418) [`82bc198`](https://github.com/RANDSUM/randsum/commit/82bc19837799d2d64cf4ced1b5f8c7c950f9ab21) Thanks [@alxjrvs](https://github.com/alxjrvs)! - In the `lanes` layout, a static term such as `+5` gets its own lane: its cell on its step, then a line down to the Result row, where it shows again beside the dice. A roll whose only step is a term now has a Result row too.

- [#1316](https://github.com/RANDSUM/randsum/pull/1316) [`d03bfdb`](https://github.com/RANDSUM/randsum/commit/d03bfdb88ae5a3c1fb30819d062f8dc85bfdd7cd) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `tokenize()` now emits token keys that exist in `NOTATION_DOCS`.
  
  The single-pass lexer gave every drop token the key `drop` and every explode
  sequence token `!s`, while `NOTATION_DOCS` documents them as `L`, `H`, `D{..}`,
  `!s{..}`, `!i` and `!r`. Drop tokens now carry `L`, `H` or `D{..}`, and explode
  sequence tokens carry `!s{..}`, `!i` or `!r`, as the docs already described.
  
  `NOTATION_DOCS` also gains entries for the two keys it was missing: `xN` (repeat)
  and `label` (annotation). They are not added to `MODIFIER_DOCS` or `DICE_DOCS`.
  
  Any consumer that looked tokens up in `NOTATION_DOCS` by key, such as a notation
  highlighter, painted these valid tokens as unknown.

## 2.0.0

### Major Changes

- [#1169](https://github.com/RANDSUM/randsum/pull/1169) [`42e6d92`](https://github.com/RANDSUM/randsum/commit/42e6d9256ea17b93bc7480bbce3de521ee14af6c) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Re-release of `@randsum/mcp` as a complete rewrite, superseding the pre-audit 1.x line already on npm. The server now exposes `roll`, `validate`, and `roll_game` tools built on `@randsum/roller` 4.x and `@randsum/games` 4.x (snake_case result strings), with seeded reproducibility via `@randsum/roller/random`. The package version is aligned above the existing 1.1.0 so `latest` moves forward, not backward.

## 0.1.0

### Minor Changes

- [#1152](https://github.com/RANDSUM/randsum/pull/1152) [`2110e9b`](https://github.com/RANDSUM/randsum/commit/2110e9b3e4630bb88ce8868951d45401422eea84) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Initial release of `@randsum/mcp` — a Model Context Protocol stdio server that
  exposes the RANDSUM dice ecosystem to AI agents. Ships the `randsum-mcp` binary
  and three tools:

  - **`roll`** — roll RANDSUM notation (e.g. `4d6L`, `2d20+5`) with an optional
    `seed` for deterministic results; returns the total, per-pool rolls, and a
    description.
  - **`validate`** — validate dice notation, returning a description when valid and
    a suggested fix when not.
  - **`roll_game`** — roll for a specific game system (`blades`, `daggerheart`,
    `fate`, `fifth`, `pbta`, `root-rpg`, `salvageunion`), interpreting the dice per
    that game.

### Patch Changes

- [#1158](https://github.com/RANDSUM/randsum/pull/1158) [`cba0564`](https://github.com/RANDSUM/randsum/commit/cba05643b8cc9c1fb4d0f97bf5ac70f66f369d3b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Replace the local seeded LCG in `src/rng.ts` with a re-export of
  `createSeededRandom` from `@randsum/roller/random`. The roller factory carries
  the same negative-seed normalization the MCP copy had, so seed sequences
  (including negative seeds) are unchanged.
