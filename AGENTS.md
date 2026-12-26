# AGENTS.md

Instructions for coding agents working in this repository. Each package and app has its own `AGENTS.md` with the detail for that directory. Claude Code reads them through the `CLAUDE.md` beside each one.

## Architecture

Bun workspace monorepo for a dice rolling ecosystem targeting tabletop RPGs. All packages are TypeScript, published to npm under `@randsum`. Three pieces live in their own repositories: `@randsum/ui` in RANDSUM/ui, the Claude Code plugin in RANDSUM/claude-plugin, and the Discord bot starter in RANDSUM/discord-bot-template.

- **`@randsum/roller`** (`packages/roller/`): zero-dependency dice engine with built-in notation parsing and validation. Every other package depends on it via `workspace:~`.
- **`@randsum/games`** (`packages/games/`): code-generated game interpretations as subpath exports: `blades`, `daggerheart`, `fate`, `fifth` (D&D 5e), `pbta`, `root-rpg`, `salvageunion`, plus `schema` (the codegen/validation API) and `tables` (rolls on tables the caller owns).
- **`@randsum/mcp`** (`packages/mcp/`): MCP server exposing `roll`, `validate` and `roll_game`.
- **`@randsum/ui`** (RANDSUM/ui, from npm here): the roller as Lit Web Components (`<randsum-roller size="mini|compact|max">` plus each part as its own element), one subpath per element (lodash style), with React, Vue and React Native (`native`) wrappers, Svelte types and an `ssr` entry; no root entry. It stands alone: Kith.town uses RANDSUM, never the reverse, so no published RANDSUM package names a Kith.town package. It reads Kith.town's `--st-*` theme roles where its own `--rsui-*` tokens are unset (a CSS variable name, not an import). Depends on roller, games and lit; React, React Native, Vue, Svelte and `@lit-labs/ssr` are optional peers.
- **`@randsum/discord`** (`packages/discord/`): the Discord dice bot kit: request verification, dispatch, reroll buttons, the reply renderer and `gameCommand`, which makes a slash command from a game's spec. `apps/discord-bot` is built on it; RANDSUM/discord-bot-template is the starter a new bot copies.
- **`@randsum/api`** (`apps/api/`, private): Cloudflare Worker at api.randsum.dev serving the `/v1` REST API and `/mcp`, the hosted `@randsum/mcp` behind the Claude connector.
- **`@randsum/discord-bot`** (`apps/discord-bot/`, private): Discord bot, a Cloudflare Worker at bot.randsum.dev.
- **`@randsum/site`** (`apps/site/`, private): Astro + Starlight docs site at randsum.dev. It builds the notation spec, served at notation.randsum.dev (randsum.dev 301s `/spec` there), and the Roller app at app.randsum.dev, whose product page is `/app`. Its rollers are `@randsum/ui` components, wrapped in `src/components/rollers/` and server-rendered by `ServerRoller.astro`.
- **Claude Code plugin** (RANDSUM/claude-plugin): the `randsum` plugin. The root `.claude-plugin/marketplace.json` still lists it, pointing at that repository, so people who added this repo's marketplace keep getting it. Its `/roll` mod bundles roller's `roll()` from a roller release tag. The root `.mcp.json` holds the maintainers' ops server and never ships.

Game packages never depend on each other, only on `@randsum/roller`.

Boundaries are enforced by tools, not review. Bun's isolated linker (`bunfig.toml`) lets a package import only what its own `package.json` declares. Biome's `noImportCycles` rejects import cycles, and `noRestrictedImports` rejects reach-ins to `@randsum/*/src` or `@randsum/*/dist`. Games are subpaths of one package, so the linker cannot keep them apart: a `biome.json` override bans `@randsum/games/<game>` imports (except `/schema`) in the hand-written `packages/games/src/**`, and `packages/games/__tests__/generated-imports.test.ts` holds each `*.generated.ts` entry to `@randsum/roller*`, `./types` and `./lib/**`. Biome excludes `*.generated.ts`, so `noImportCycles` does not see edges through them.

## Commands

```bash
bun install                              # Install dependencies (also installs the Lefthook hooks)
bun run build                            # Build all packages (bunup: ESM + DTS, no CJS)
bun run test                             # Run all tests (bun:test, recursive)
bun run typecheck                        # TypeScript strict check (packages + scripts/)
bun run knip                             # Find unused files, deps, and exports
bun run check                            # Repo gates, per-package build + typecheck + test, knip, size, plugin version
bun run fix:all                          # Auto-fix lint + format issues (Biome)

bun run --filter @randsum/roller test    # One package
bun test packages/roller/__tests__/core/surface.test.ts   # One test file
bun run --filter @randsum/roller size    # Bundle size (size-limit); `bun run size` runs all
bun run site:dev                         # Astro dev server (localhost:4321)
bun run                                  # List every root script
```

Run `bun run check` before you push. `bun test` does not typecheck, so a passing test can still break `typecheck`.

Then review the change (`/code-review` in Claude Code) until it passes, and stamp it: `bun review-stamp stamp pass`. CI's Review check, shared from [alxjrvs/ci](https://github.com/alxjrvs/ci) with its Audit check, fails any commit without a passing stamp for its exact diff. Never stamp without the review.

## TypeScript Conventions

- Strict mode with `isolatedDeclarations`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`
- `const` only: `let` is banned by a Biome GritQL plugin
- `import type { X }` for type-only imports
- Explicit return types on exported functions
- PascalCase for types, interfaces and enums; UPPER_CASE for enum members
- No `any`: use `unknown` with type guards
- No `as unknown as T`: banned by a Biome GritQL plugin (plain and parenthesized forms)
- No semicolons, single quotes, no trailing commas (Biome formatter)
- Discriminated unions use `kind` or `type` as the discriminant
- `roll()` accepts plain numbers and notation strings, not branded or opaque types
- All errors extend `RandsumError`. Roller exports `NotationParseError`, `ModifierError`, `ValidationError` and `RollError` (`@randsum/roller/errors`); games exports `SchemaError`. `roll()` throws on invalid input.
- Game subpaths re-export `GameRollResult`, `RollRecord` and `SchemaError`. Internal types stay internal. Use `export type` for type-only re-exports.

## Testing

- `bun:test` (`import { describe, expect, test } from 'bun:test'`), in `__tests__/` directories
- Property-based tests use `fast-check` with a `.property.test.ts` suffix
- Stress tests import `STRESS_ITERATIONS` from `__tests__/stressIterations.ts`
- Seeded random: `createSeededRandom(42)` from test-utils

## Build Output

Publishable packages produce ESM only: `dist/<entry>.js` plus `dist/<entry>.d.ts`, never `.cjs` or `.d.cts`. Game subpaths compile to `dist/<game>.generated.js`. Bundle size limits live only in each package's `size-limit` block in `package.json` (games: `.size-limit.ts`); never copy the figures into prose.

## Releases

Releases are automated with changesets and npm Trusted Publishing. Your part is one step: when a published package (`roller`, `games`, `mcp`, `discord`) changes, add a changeset. Write `.changeset/<short-name>.md` by hand (`bun run changeset` is an interactive menu, for people), then run `bun run check:changesets`:

```markdown
---
'@randsum/roller': patch
'@randsum/games': patch
'@randsum/mcp': patch
---

Say what changes for someone who uses the package.
```

Every RANDSUM npm package shares its major and minor version; only the patch differs. The four published here are one `linked` group in `.changeset/config.json`, and `version:packages` runs `scripts/lockstep-minor.ts` first, which raises all four whenever any pending changeset is a minor or a major. A patch releases only the packages it names, except that a changeset releasing roller or games must also release mcp, which bundles them. `bun run check:changesets` fails otherwise. `@randsum/ui` (RANDSUM/ui) follows each new minor from its own repository: its `check:version` fails until it does.

Never run `npm publish` or `bun publish` yourself: npm would ship the literal `workspace:~` range. Publishing goes only through `scripts/publish.ts`. The release workflow is described in `CONTRIBUTING.md`.

## Key Patterns

- **Code-generated games**: each game is a `.randsum.json` spec compiled by `packages/games/codegen.ts` into `packages/games/src/<game>.generated.ts`. Edit the spec, then `bun run --filter @randsum/games gen`; never edit generated files.
- **Spec-first modifiers**: a modifier is defined in the RDN spec first (github.com/RANDSUM/notation-spec: rules, lexicon, conformance tests), then implemented here as one module in `packages/roller/src/core/modifiers/` (behavior, roll-record step, notation and description). Roller's lexer reads its tokens from the spec's lexicon. Modifiers run in the order written, pool modifiers before total ones (RDN Section 6.3). See `packages/roller/AGENTS.md` and the `add-modifier` skill.
- **Notation spec**: https://notation.randsum.dev/ is the formal specification (taxonomy, pipeline, conformance, syntax). It lives in its own repository, github.com/RANDSUM/notation-spec, with its conformance vectors, claims and the `rdn-conformance` runner; spec changes are made and released there as `@randsum/notation-spec`. This repo reads the published package: the site renders it, and roller's `conformance` script runs the runner against roller (`packages/roller/__tests__/spec/adapter/`).

```typescript
roll(20) // Number: 1d20
roll("4d6L") // Notation string
roll("1d6+3", "3d6") // Multiple arguments combined
roll("d%") // Percentile: 1d100
roll("4dF") // Fate Core: 4 Fate dice (-4 to +4)
roll("dF.2") // Extended Fudge die (-2 to +2)
roll("5d6W") // D6 System wild die
roll("g6") // Geometric die (reroll while max; sum all rolls)
roll("3DD6") // Draw die (no replacement)
roll("4d6Lx6") // Repeat operator (6 ability scores)
roll("2d6+3[fire]") // Annotation/label
roll("4d6//2") // Integer division
roll("5d10F{3}") // Count failures <= 3
```

Key syntax: `NdS`, `+X`/`-X`, `L`/`H` (drop lowest/highest), `R{<3}` (reroll), `!` (explode), `!{condition}`, `U` (unique), `C{<1,>6}` (cap), `d%`, `dF`/`dF.2`, `W` (wild die), `F{N}` (count failures), `//N`, `%N`, `gN`, `DDN`, `xN` (repeat), `[text]` (annotation).

## Git Hooks (Lefthook)

- **pre-commit**: `bun install --frozen-lockfile`, then in parallel Biome (`check --write`), typecheck and `gen:check`.
- **pre-push**: in a Claude Code session, the review stamp first; then build, then in parallel `gen:check`, tests and knip.

A failing step prints its own fix (`fail_text` in `lefthook.yml`). Do not `--no-verify` past a real failure. CI never installs the hooks.

## Troubleshooting

- **Fresh tree**: `@randsum/*` resolve to `dist/`, so run `bun run build` before typecheck or tests; TS2307 or `Cannot find module '@randsum/roller'` means it has not run.
- **Biome**: the common failures are the `no-let` plugin, `useImportType`, the `as unknown as T` plugin, and the site's design-token plugins (`no-raw-color`, `no-raw-type`, `no-raw-shape`, `no-uppercase-labels`, `no-decorative-gradient`), which reject raw design values outside `apps/site/src/styles/theme.css` (see `apps/site/AGENTS.md`).
- **Types**: `isolatedDeclarations` wants explicit return types; `exactOptionalPropertyTypes` rejects assigning `undefined` to an optional property whose type lacks `| undefined`; `noUncheckedIndexedAccess` makes index access return `T | undefined`.
- **Bundle size**: usually a heavy import leaked into an entry. Roller's `dist/tokenize.js` carries the lexer, the modifiers' readers and every module's text, but not the expression parser, its checks or doc data: `tokenize` reads each token on its own, so keep `parse` out of it.
- **Codegen**: `bun run --filter @randsum/games gen:check` fails when a spec and its generated file disagree; regenerate with `gen`.

## Agent Docs

`AGENTS.md` files are the instructions every agent reads; each has a `CLAUDE.md` beside it that imports it for Claude Code. Edit the `AGENTS.md`, never the shim. `bun run check:doc-claims` fails when agent-facing prose names a script, path, import, notation or size figure the code does not have, or when an `AGENTS.md` loses its `CLAUDE.md` shim.
