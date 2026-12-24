# Notation types and helpers

The notation engine is `src/core/` (see `packages/roller/AGENTS.md`): one lexer driven by the RDN lexicon, one parser, one set of checks. Do not add a second parser or a regex per surface. What is left here is the public shape of notation and small helpers around it:

- `types.ts`: `DiceNotation`, `RollOptions`, `ModifierOptions` and the other public types. `templateLiterals.ts` types notation strings.
- `text.ts`: the character rules of RDN Section 8. Trim notation only with `trimWhitespace` (space, tab, CR, LF), never `String.prototype.trim()`, which also strips U+FEFF and U+00A0. `disallowedInText` finds a code point annotation or face text may not hold.
- `suggestions.ts`: `suggestNotationFix`, spellings from other dice tools and their RDN form. A suggestion is always valid notation that keeps every part of the roll.
- `isDiceNotation.ts`, `validateNotation.ts`, `tokenize.ts`, `parse/notationToOptions.ts` and `transformers/`: the public entry points, re-exported from `src/core/`.

Input over 1000 characters (not counting whitespace at either end) is rejected on every surface; the lexer is linear, so it is ReDoS-free. Keep it that way.
