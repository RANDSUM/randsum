---
'@randsum/roller': major
'@randsum/games': major
'@randsum/mcp': minor
'@randsum/ui': minor
'@randsum/discord': minor
---

Roller runs on a new engine built from the RANDSUM Dice Notation spec (RDN 0.11.0) and its conformance suite. Its lexer reads every token from the spec's lexicon, the same data the Rust port uses, so the TypeScript and Rust rollers accept exactly the same notation. A seeded `randomFn` gives the same dice as before for every die but draw dice (`DD6`), whose shuffle changed. Rolling from notation is as fast as before or faster.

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
