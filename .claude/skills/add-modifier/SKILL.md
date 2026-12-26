---
name: add-modifier
description: Add a new modifier to RDN and @randsum/roller, spec first (spec, lexicon and tests in RANDSUM/notation-spec, then the roller's module in src/core/modifiers)
disable-model-invocation: true
---

# Add a Modifier, spec first

A modifier is defined once, in the RDN spec, and every roller (this TypeScript one, the Rust port in RANDSUM/randsum-rs) catches up to it. The spec repository, github.com/RANDSUM/notation-spec, holds the rules, the lexicon (the notation's tokens as data) and the conformance suite; roller reads all three from the `@randsum/notation-spec` package. So adding a modifier takes two pull requests: one there, then one here.

## Precondition: ask if missing

1. **Name**: the feature's name in the spec (`Explode Once`) and its options key in camel case (`explodeOnce`).
2. **Notation**: its spelling and operand (`!o`, `!o{>5}`).
3. **Semantics**: what it does to the pool or the total, and its stage and channel.
4. **Fit**: the spec asks any addition to be mechanical, game-agnostic, to have precedent in other dice tools and to combine with other modifiers. A modifier that only renames or combines existing ones (an alias or macro) needs little roller code.

## 1. In RANDSUM/notation-spec

Follow that repository's `AGENTS.md`. In outline:

1. Write the rules and the ABNF in a new spec version (`spec/v<version>.md`).
2. Add the feature to the lexicon (`lexicon/v<version>.json`): its record in `features` (status, stage, verb, channel, priority) and its token in `tokens` (rule, literals, operand, level, section, and the overlap fields `after`, `notBefore`, `rejectBefore` where it shares a spelling).
3. Add conformance vectors and a claim test for every checkable claim.
4. Release the package to npm.

## 2. In this repository

1. **Take the release.** Raise `@randsum/notation-spec` in `packages/roller/package.json` (and in `apps/site` for the rendered spec), `bun install`, then regenerate the lexer's data: `bun packages/roller/scripts/gen-lexicon.ts`. `bun run --filter @randsum/roller lexicon:check` fails until `src/core/lexicon.generated.ts` matches the package. The lexer reads every token from that file, so the new spelling lexes with no lexer change.
2. **Parse it.** Add the AST variant to `ModifierKind` in `packages/roller/src/core/ast.ts`, and in `packages/roller/src/core/parser.ts` map the lexicon rule (`case 'mod-<rule>'`, and any `alt-` spelling) onto it. Rules the grammar cannot carry (a value out of the die's range, a modifier the die type cannot take, what may not combine) go in `packages/roller/src/core/check.ts`, each message citing its spec section.
3. **Add its record key.** Add `<key>?: <Options>` to `ModifierOptions` in `packages/roller/src/notation/types.ts`: the modifier's name and shape in a record's `parameters.modifiers` and its `steps`.
4. **Write the module.** A module in `packages/roller/src/core/modifiers/` (the family file it belongs to, such as `explode.ts` or `filter.ts`) implements the feature end to end. Its `ModifierModule` (`modifiers/types.ts`) has:
   - `features`: the lexicon feature names it implements, and `types`: the AST types it runs.
   - `pool(m, pool, ctx)` or `total(m, pool, total)`: the behavior. Draw dice only through `ctx.roller`. Return the detail (`replacements`, `explosions`) its step in the record shows.
   - `option` and `toOptions`: its record key and its object form in a record.
   - A `<key>Text: OptionText` beside it: the category (the feature's verb), its notation and its description, in plain words.

   Register the module in `MODULES` and the text in `TEXT` in `packages/roller/src/core/modifiers/index.ts`. `TEXT` covers every `ModifierOptions` key, so a missing entry is a type error. An arithmetic operator instead goes in `ARITHMETIC` in `modifiers/arithmetic.ts`.
5. **Docs data.** Add its group to `packages/roller/src/docs/modifierDocData.ts` and to `MODIFIER_DOCS_BY_NAME` at its priority position. `__tests__/docs/modifierDocSync.test.ts` checks the order, the category against `TEXT`, and the counts.
6. **Tokens for display.** If the docs key differs from the rule's, add the rule to `KEYS` in `packages/roller/src/core/tokenize.ts`, and its key to `TOKEN_MODIFIERS` in RANDSUM/ui's `src/internal/ink.ts` so the input colours it.

## Tests

The conformance suite is the test of behavior: `bun run --filter @randsum/roller conformance` runs every vector and claim test of the release, and the new ones fail until the module is right. Besides it:

- `packages/roller/__tests__/core/modules.test.ts` fails while a lexicon feature has no module, or a module names a feature the lexicon lacks.
- `packages/roller/__tests__/spec/` backs every claim of the spec with a test citing its id (`[6.5.2#4]`); `coverage.test.ts` fails on a new claim nothing cites. After raising the package, cite each new claim.
- `packages/roller/__tests__/core/surface.test.ts` holds corner cases of the public functions (roll arguments, steps and draws, tokens, validation) that no vector reaches.

## Public docs and release

- Update `llms.txt` at the repo root if the public notation surface changes, and, in RANDSUM/claude-plugin once the release is out, `plugins/randsum/skills/dice-rolling/references/NOTATION.md` with the quick reference in its `SKILL.md`.
- After the roller release, run the `plugin:roller` script in RANDSUM/claude-plugin with the new version so its `/roll` bundle picks up the modifier, and bump the plugin's version.
- Write a changeset by hand (`.changeset/<short-name>.md`; Releases in the root `AGENTS.md` shows the format) releasing `@randsum/roller`, `@randsum/games` and `@randsum/mcp`.

## Verification

```bash
bun run --filter @randsum/roller check      # build, typecheck, tests, conformance, lexicon
bun run --filter @randsum/roller size
bun run lint
bun run check                               # the whole repo, before pushing
```

## Common traps

- **`lexicon:check` fails**: `src/core/lexicon.generated.ts` is stale; regenerate it, never edit it.
- **`size` grows**: the tokenize entry carries every module's text, so a large table or doc data in a module shows there. Doc data stays in `src/docs/modifierDocData.ts`.
- **`exactOptionalPropertyTypes`**: assign optional fields conditionally rather than spreading `undefined`.
- **`noUncheckedIndexedAccess`**: index access may be `undefined`; narrow it.

## Commit

Conventional commit, scoped to `roller`:

```
feat(roller): add <name> modifier
```
