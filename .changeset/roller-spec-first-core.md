---
'@randsum/roller': major
'@randsum/games': major
'@randsum/mcp': minor
'@randsum/ui': minor
---

Roller runs on a new engine built from the RANDSUM Dice Notation spec (RDN 0.11.0) and its conformance suite. Its lexer reads every token from the spec's lexicon, the same data the Rust port uses, so the TypeScript and Rust rollers accept exactly the same notation. `roll()` returns the same shape as before: each record's `modifierLogs` say what every modifier did, and `description` says it in words. A seeded `randomFn` gives the same results as before for every die but draw dice (`DD6`), whose shuffle changed. Rolling from notation is as fast as before or faster.

What changes for callers:

- **Invalid notation always throws `NotationParseError`**, whatever the reason: a typo, a modifier that cannot apply (`1d6L`), a limit (`10000d6x101`) or a character the notation can't hold. Before, some of these threw `ValidationError` or `ModifierError`. Messages are new and name the spec section, and `context.position` points at the problem. Options objects still throw `ValidationError` for bad values and `ModifierError` for their modifiers. A `randomFn` that answers outside `[0, 1)` now throws `RollError`.
- **Dice with word faces take no modifiers** (`3d{fire,ice}L`, or an options object with `sides: ['a', 'b']` and `modifiers`), as the spec says: words have no order and no total.
- **`**N` takes no label** (`2d6**2[fire]`), and **`g6ms{<9}` is valid**, as the grammar says.
- **Special dice keep their label** in their record (`2dF[luck]`).
- **Options objects check their counts**: a limit, depth, drop or keep count or explode sequence size must be a whole number no smaller than notation could write (`{ compound: -1 }` and `{ drop: { lowest: -1 } }` now throw `ModifierError`). A die with word faces can't take `arithmetic: 'subtract'`.
- **`tokenize`** returns the lexer's tokens: an operator and its number stay one token (`+5`), a token's category is its feature's verb in the spec, and text the lexer cannot read is one `unknown` token rather than being read past.
- `validateNotation`, `notationToOptions`, `isDiceNotation`, `notation()` and `tokenize` read notation through the same parser as `roll()`, so they always agree with it.

`@randsum/ui`'s notation field explains invalid notation with the roller's reason. `@randsum/mcp` reports `INVALID_NOTATION` for every notation the spec rejects.
