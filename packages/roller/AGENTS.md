# @randsum/roller — Core Dice Engine

The `roll()` function, notation parsing, validation, tokenization, and the modifier roll pipeline. Every other package depends on this one. Zero runtime dependencies, ESM-only output.

Roller is written spec first. The RANDSUM Dice Notation (RDN) spec, its lexicon (the notation's tokens as data), its conformance vectors and its claims live in github.com/RANDSUM/notation-spec and arrive as the `@randsum/notation-spec` devDependency. The engine in `src/core/` reads its tokens from that lexicon and is tested by that suite, the same one the Rust port in RANDSUM/randsum-rs runs. There is no separate `@randsum/notation` package (ADR-005), and no second parser: ADR-020 records the design.

## What belongs here

Everything dice-notation and dice-rolling: notation parsing, validation, formatting and tokenization; modifier behaviors, descriptions and notation; RNG; roll execution; static notation docs; roll records and their steps.

Game-specific interpretation (outcome tables, pool conditions, critical thresholds) belongs in `packages/games/`. Evaluate any new notation primitive against ADR-006 (Notation Scope Boundary) first, then add it to the spec before the roller (`.claude/skills/add-modifier/SKILL.md`).

## Public API

- `roll(...args)` accepts a number of sides (`roll(20)`) or a notation string (`roll("4d6L")`), several combined into one total (`roll("1d6+3", "3d6")`); there is no options-object input. An optional `RollConfig` (`{ randomFn }`) goes **last**. Returns `{ total, values, rolls, draws, expressions }`, where `total` is null for dice with string faces (RDN 4.2); `rolls` holds one record per die expression with its sign in `parameters.arithmetic`, and arithmetic between die expressions lives only in `expressions`. Each record holds its `notation`, `description`, `parameters` (a plain object) and `steps` (the dice as rolled, each modifier as it ran with the pool it left and where each die came from, then the arithmetic); `expressions` holds each argument's expression tree as it ran, every node with its value, a pool group with its steps, so any roll shows how its dice reached the total; `createReplayRandom(result.draws)` repeats the roll. Throws on invalid input, and with no argument.
- Errors (`./errors`): `RandsumError` and its subclasses. Invalid notation always throws `NotationParseError` (with the spec section in its message, a `context.position` and an optional `suggestion`); an argument that is neither notation nor a whole number of sides throws `ValidationError`; a failure only rolling shows (a source answering outside [0, 1), too many draws, Unique running out) throws `RollError`. There is **no `SchemaError`** here; it lives in `@randsum/games`.
- Subpaths are declared in `package.json` `exports`: `.`, `./roll`, `./errors`, `./validate`, `./tokenize`, `./docs`, `./random`, `./results`.
- `./docs` is pure static `NotationDoc` data and pulls in no roll-engine or parse code. Keys are case-sensitive canonical shorthand (`'L'`, not `'l'`), even though the parser is case-insensitive; `tokenize` gives each token its docs key.
- All type exports use `export type`. Shared types live in `src/types/` and `src/notation/types.ts`.

## The engine (`src/core/`)

- `lexer.ts` reads every token, operand and overlap rule from `lexicon.generated.ts`, generated from the installed `@randsum/notation-spec` by `bun scripts/gen-lexicon.ts`; `bun run lexicon:check`, part of `check`, fails when they differ. Never edit it by hand. The lexer holds only the state machine (what may follow what, where whitespace may fall).
- `parser.ts` builds one expression tree (`ast.ts`) with spans, rewriting alternative spellings to RDN modifiers; `check.ts` holds every rule the grammar cannot carry, each message citing its section.
- `evaluate.ts` runs the tree against a `DiceSource`, which answers which face a die shows (a position from 1 to its sides), through `roller.ts`. `roll.ts` is `roll()`: it maps a `RandomFn` onto a source (recording each face drawn as `draws`), plans each argument into a tree, and builds the records and their steps from the evaluation (`records.ts`, with `layout.ts` placing arithmetic in them).
- `notation.ts` (`validateNotation`, `isDiceNotation`), `describe.ts` (a record's object form as notation and words) and `tokenize.ts` read notation through the same parser, so every public function agrees with `roll()`.
- `conformance/` (beside `src/`) answers the conformance runner's requests with the evaluator and a face source (`respond.ts`, wrapped by `adapter.ts`); `__tests__/core/conformance.test.ts` requires every vector at Level 4 and every claim test through it. `bun run conformance` runs the same suite through `roll()` and `createReplayRandom` instead (`__tests__/spec/adapter/`).

## Modifier modules

Each modifier is one module in `src/core/modifiers/`, grouped by family (`clamp.ts`, `substitute.ts`, `explode.ts`, `filter.ts`, `total.ts`; arithmetic in `arithmetic.ts`). A `ModifierModule` (`modifiers/types.ts`) names the lexicon features it implements and holds the behavior (`pool` or `total`, returning the detail of its step) and its object form for records (`toOptions`); its `<key>Text` beside it holds its category, notation and description. `MODULES` and `TEXT` in `modifiers/index.ts` register them; `TEXT` covers every `ModifierOptions` key, so a missing one is a type error, and `__tests__/core/modules.test.ts` fails while a lexicon feature has no module.

Modifiers run in the order written, pool modifiers before total ones (RDN Section 6.3). Adding one starts in the spec repository: follow `.claude/skills/add-modifier/SKILL.md` (in Claude Code, `/add-modifier`).

## Bundle size limits

The `size-limit` block in `package.json` is the only copy of the budgets, one per JS entry. There is no `.d.ts` entry: size-limit runs files through esbuild, which strips types, so a declaration entry could never fail.

## Plugin bundle

The Claude Code plugin's `/roll` mod rolls with `plugins/randsum/hooks/roller.generated.js`, a bundle of `src/roll/index.ts`. After changing anything under `src/`, run `bun run plugin:roller` from the repo root and commit the result; `bun run check:plugin-roller` fails in CI otherwise. A new bundle changes the plugin, so also bump `version` in `plugins/randsum/.claude-plugin/plugin.json`.

## Conformance vectors

The RDN spec, its conformance vectors, its claims and the `rdn-conformance` runner live in github.com/RANDSUM/notation-spec and reach this repo as the `@randsum/notation-spec` devDependency. `bun run conformance` (part of `check`) runs every vector and claim test against roller through `__tests__/spec/adapter/adapter.ts` and requires Level 4 with the Records, Descriptions and Seeded profiles (`--descriptions --seeded`, RDN Sections 10.9.1 to 10.9.3): the adapter answers each roll with its record, each step with the sentence of the spec's Table 10.3, and rolls a request's `seed` with `createSeededRandom`; a roller change that breaks one fails there.

`__tests__/spec/` backs every claim of the spec with a test (Jrvs: every claim, even one a vector covers). The claims are listed in the package's `claims/v<version>.json` (now v0.15.0), one per sentence, table row, example line or ABNF rule of the normative text, each with an id such as `6.5.2#4`; a test cites the ids it checks in brackets in its title (`[6.5.2#4]`), and `coverage.test.ts` fails on a claim no test cites and on a citation of a claim the spec no longer makes. The spec changes in its own repository; when roller moves to a release of the package that adds claims, back each new one here. Tests of Sections 10 and 11.3 are in `__tests__/spec/s10-conformance-levels/conformance-claims.test.ts`, of the Records profile in `s10.9-records-profile.test.ts`, of the Descriptions profile in `s10.9.2-descriptions-profile.test.ts`, and of the Seeded profile in `s10.9.3-seeded-profile.test.ts`.

The conformance suite is the engine's test suite (Jrvs: "we can delete all the core tests except for the conformance ones, assuming those confomance ones also include corner case and coverage tests"). Corner cases of the public functions that no vector reaches (roll arguments, tokens, validation messages, random sources, record steps) are in `__tests__/core/surface.test.ts`; keep line coverage of `src/` near complete with `bun test --coverage` when adding code.

## Commands

```bash
bun run test        # bun:test
bun run build       # bunup: ESM + DTS
bun run typecheck   # bun check
bun run size        # size-limit
bun run conformance # rdn-conformance --level 4 --require-claims --descriptions --seeded through roll()
bun run check       # build + typecheck + test + conformance + lexicon:check
```

From the repo root: `bun run --filter @randsum/roller <script>`.

## Publishing

In-repo `sideEffects` stays `true` (bunup self-DCE otherwise breaks the dist); that script flips it to `false` in the tarball. See ADR-018.
