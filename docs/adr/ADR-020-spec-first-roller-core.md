# ADR-020: A Spec-First Roller Core

## Status

Accepted (December 2026, roller's next major version). Supersedes ADR-007.

## Context

Roller's notation support had grown from its own code: regex schemas per modifier, a lexer built from them, and behaviors in a second tree. The RDN spec described what that code did. Two changes turned the relationship around: the spec moved to its own repository (RANDSUM/notation-spec) with a conformance suite that checks any implementation, and a second implementation, a Rust port, began from the spec alone. Every spelling, rule and test now has one home that both rollers read.

Jrvs asked for the TypeScript roller to be rewritten as a new major version from the conformance suite, sharing what it can with the Rust port, with the conformance tests replacing the engine's own unit tests, and with the same `roll()` output: what happened in the roll, step by step, and descriptions in plain words.

## Decision

- **The lexicon decides tokens.** `@randsum/notation-spec` publishes the lexicon (`lexicon/v<version>.json`), every token Appendix F derives with its operand, feature, level and section. Roller generates `src/core/lexicon.generated.ts` from it, and its lexer holds only the state machine. The Rust port generates its lexer from the same file.
- **One parser, one tree.** `src/core/parser.ts` builds one expression tree with spans for every public function: `roll()`, `validateNotation`, `isDiceNotation` and `tokenize`. `src/core/check.ts` holds the rules the grammar cannot carry, each citing its section. Invalid notation always throws `NotationParseError`.
- **One module per modifier.** A module in `src/core/modifiers/` holds a modifier's behavior, the detail of its step, its object form in records, and its notation and description. Nothing keeps behavior apart from the tokenize path any more: `tokenize` describes tokens with the modules' text, and its budget grows to carry them.
- **Dice answer with faces.** The evaluator asks a `DiceSource` which face a die shows. `roll()` maps a `RandomFn` onto it as `floor(fn(die) * sides) + 1`, so a seeded `randomFn` gives the same results as before for every die but draw dice.
- **The conformance suite is the test suite.** The vectors and claim tests of the installed release, the claim-by-claim tests in `__tests__/spec/`, and corner cases of the public functions in `__tests__/core/surface.test.ts` replace the old engine's unit tests.
- **Notation in, records out.** `roll()` takes notation and numbers only; the options-object input and its converters (`notationToOptions`, `optionsToNotation`, `optionsToDescription`) are gone. A record still shows its dice as a plain object (`parameters`), stores each field once, and carries `steps` recorded as the roll ran, which replace `modifierLogs` and `traceRoll`. A result's `draws` replay through `createReplayRandom` to repeat a roll exactly.
- **Spec first.** A new modifier is written into the spec, the lexicon and the conformance suite, released, and then implemented here (`.claude/skills/add-modifier/SKILL.md`).

## Consequences

- Adding a modifier takes two pull requests and a spec release, and every roller gets the same definition and tests.
- Notation the spec rejects is rejected everywhere, and options objects are no longer input, which some callers will see as breaking changes: modifiers on word faces, `**N[label]`, and messages and error classes that changed.
- The `no-tokenize-modifier-import` Biome rule and the schema/behavior split are gone; the `size-limit` budgets remain the guard on bundle size.
