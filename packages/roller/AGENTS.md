# @randsum/roller — Core Dice Engine

The `roll()` function, notation parsing, validation, tokenization, and the modifier roll pipeline. Every other package depends on this one. Zero runtime dependencies, ESM-only output.

Roller is written spec first. The RANDSUM Dice Notation (RDN) spec, its lexicon (the notation's tokens as data), its conformance vectors and its claims live in github.com/RANDSUM/notation-spec and arrive as the `@randsum/notation-spec` devDependency. The engine in `src/core/` reads its tokens from that lexicon and is tested by that suite, the same one the Rust port in RANDSUM/randsum-rs runs. There is no separate `@randsum/notation` package (ADR-005), and no second parser: ADR-020 records the design.

## What belongs here

Everything dice-notation and dice-rolling: notation parsing, validation, formatting and tokenization; modifier behaviors, descriptions and notation; RNG; roll execution; static notation docs; roll-result traces.

Game-specific interpretation (outcome tables, pool conditions, critical thresholds) belongs in `packages/games/`. Evaluate any new notation primitive against ADR-006 (Notation Scope Boundary) first, then add it to the spec before the roller (`.claude/skills/add-modifier/SKILL.md`).

## Public API

- `roll(...args)` accepts a number (`roll(20)`), a notation string (`roll("4d6L")`), an options object, or several combined into one total (`roll("1d6+3", "3d6")`). An optional `RollConfig` (`{ randomFn }`) goes **last**; placed earlier it is treated as a roll argument and fails validation. Returns `{ total, values, rolls }`; each record's `modifierLogs` say what every modifier did, and its `description` says it in words. Throws on invalid input.
- Errors (`./errors`): `RandsumError` and its subclasses. Invalid notation always throws `NotationParseError` (with the spec section in its message, a `context.position` and an optional `suggestion`); an options object's modifier throws `ModifierError` and its parameters `ValidationError`; a failure only rolling shows (a source answering outside [0, 1), too many draws, Unique running out) throws `RollError`. There is **no `SchemaError`** here; it lives in `@randsum/games`.
- Subpaths are declared in `package.json` `exports`: `.`, `./roll`, `./errors`, `./validate`, `./tokenize`, `./docs`, `./trace`, `./random`, `./results`.
- `./docs` is pure static `NotationDoc` data and pulls in no roll-engine or parse code. Keys are case-sensitive canonical shorthand (`'L'`, not `'l'`), even though the parser is case-insensitive; `tokenize` gives each token its docs key.
- `./trace` (`traceRoll`, `formatAsMath`) uses no Node-specific APIs and works in browsers.
- All type exports use `export type`. Shared types live in `src/types/` and `src/notation/types.ts`.

## The engine (`src/core/`)

- `lexer.ts` reads every token, operand and overlap rule from `lexicon.generated.ts`, generated from the installed `@randsum/notation-spec` by `bun scripts/gen-lexicon.ts`; `bun run lexicon:check`, part of `check`, fails when they differ. Never edit it by hand. The lexer holds only the state machine (what may follow what, where whitespace may fall).
- `parser.ts` builds one expression tree (`ast.ts`) with spans, rewriting alternative spellings to RDN modifiers; `check.ts` holds every rule the grammar cannot carry, each message citing its section.
- `evaluate.ts` runs the tree against a `DiceSource`, which answers which face a die shows (a position from 1 to its sides), through `roller.ts`. `roll.ts` is `roll()`: it maps a `RandomFn` onto a source, plans notation or an options object into the same tree, and builds the records (`records.ts`, with `layout.ts` placing arithmetic in them).
- `notation.ts` (`validateNotation`, `notationToOptions`, `isDiceNotation`), `describe.ts` (an options object as notation and words) and `tokenize.ts` read notation through the same parser, so every public function agrees with `roll()`.
- `conformance/` (beside `src/`) answers the conformance runner's requests with the evaluator and a face source (`respond.ts`, wrapped by `adapter.ts`); `__tests__/core/conformance.test.ts` requires every vector at Level 4 and every claim test through it. `bun run conformance` runs the same suite through `roll()` and `createReplayRandom` instead (`__tests__/spec/adapter/`).

## Modifier modules

Each modifier is one module in `src/core/modifiers/`, grouped by family (`clamp.ts`, `substitute.ts`, `explode.ts`, `filter.ts`, `total.ts`; arithmetic in `arithmetic.ts`). A `ModifierModule` (`modifiers/types.ts`) names the lexicon features it implements and holds the behavior (`pool` or `total`, returning the trace detail of its step) and its options-object form both ways; its `<key>Text` beside it holds its category, notation and description. `MODULES` and `TEXT` in `modifiers/index.ts` register them; `TEXT` covers every `ModifierOptions` key, so a missing one is a type error, and `__tests__/core/modules.test.ts` fails while a lexicon feature has no module.

Modifiers run in the order written (an options object's key order), pool modifiers before total ones (RDN Section 6.3). Adding one starts in the spec repository: follow `.claude/skills/add-modifier/SKILL.md` (in Claude Code, `/add-modifier`).

## Bundle size limits

The `size-limit` block in `package.json` is the only copy of the budgets, one per JS entry. There is no `.d.ts` entry: size-limit runs files through esbuild, which strips types, so a declaration entry could never fail.

## Plugin bundle

The Claude Code plugin's `/roll` mod rolls with `plugins/randsum/hooks/roller.generated.js`, a bundle of `src/roll/index.ts`. After changing anything under `src/`, run `bun run plugin:roller` from the repo root and commit the result; `bun run check:plugin-roller` fails in CI otherwise. A new bundle changes the plugin, so also bump `version` in `plugins/randsum/.claude-plugin/plugin.json`.

## Conformance vectors

The RDN spec, its conformance vectors, its claims and the `rdn-conformance` runner live in github.com/RANDSUM/notation-spec and reach this repo as the `@randsum/notation-spec` devDependency. `bun run conformance` (part of `check`) runs every vector and claim test against roller through `__tests__/spec/adapter/adapter.ts` and requires Level 4; a roller change that breaks one fails there.

`__tests__/spec/` backs every claim of the spec with a test (Jrvs: every claim, even one a vector covers). The claims are listed in the package's `claims/v0.11.0.json`, one per sentence, table row, example line or ABNF rule of the normative text, each with an id such as `6.5.2#4`; a test cites the ids it checks in brackets in its title (`[6.5.2#4]`), and `coverage.test.ts` fails on a claim no test cites and on a citation of a claim the spec no longer makes. The spec changes in its own repository; when roller moves to a release of the package that adds claims, back each new one here. Tests of Sections 10 and 11.3 are in `__tests__/spec/s10-conformance-levels/conformance-claims.test.ts`.

The conformance suite is the engine's test suite (Jrvs: "we can delete all the core tests except for the conformance ones, assuming those confomance ones also include corner case and coverage tests"). Corner cases of the public functions that no vector reaches (options objects, tokens, validation messages, random sources, traces) are in `__tests__/core/surface.test.ts`; keep line coverage of `src/` near complete with `bun test --coverage` when adding code.

## Commands

```bash
bun run test        # bun:test
bun run build       # bunup: ESM + DTS
bun run typecheck   # bun check
bun run size        # size-limit
bun run conformance # rdn-conformance --level 4 --require-claims through roll()
bun run check       # build + typecheck + test + conformance + lexicon:check
```

From the repo root: `bun run --filter @randsum/roller <script>`.

## Publishing

In-repo `sideEffects` stays `true` (bunup self-DCE otherwise breaks the dist); that script flips it to `false` in the tarball. See ADR-018.
