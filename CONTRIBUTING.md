# Contributing to RANDSUM

Thanks for your interest in contributing! This guide covers everything you need to get started.

## Prerequisites

- [Bun](https://bun.sh) >= 1.5.0 (enforced by `engines`)
- [Node.js](https://nodejs.org) >= 22.23.4 (enforced by `engines`)
- Git

## Setup

```bash
git clone https://github.com/RANDSUM/randsum.git
cd randsum
bun install
bun run check      # Verify everything works
```

## Project Structure

See the Architecture section of [`AGENTS.md`](AGENTS.md) for every package and app. The site (`apps/site/`) also builds the notation spec, served at notation.randsum.dev (randsum.dev 301s `/spec` there).

## Adding a New Game

Game packages are code-generated from `.randsum.json` specs. To add a game:

1. Create `packages/games/<shortcode>.randsum.json` with the game spec
2. Run `bun run --filter @randsum/games gen` to generate the TypeScript module
3. Add tests in `packages/games/__tests__/<shortcode>.test.ts`
4. Add a subpath export to `packages/games/package.json`

See `packages/games/AGENTS.md` for detailed patterns and conventions.

## Testing

- Framework: `bun:test` (`import { describe, expect, test } from 'bun:test'`)
- Tests go in `__tests__/` directories
- Property-based tests use `fast-check` (suffix: `.property.test.ts`)
- Run all tests: `bun run test`
- Run one package: `bun run --filter @randsum/roller test`

## Code Style

- TypeScript strict mode with `isolatedDeclarations` and `exactOptionalPropertyTypes`
- `const` only (no `let`), `import type` for type-only imports
- No `any`, no `as unknown as T` -- use type guards
- Explicit return types on exported functions
- Biome formatter: no semicolons, single quotes, no trailing commas

See the root `AGENTS.md` for the full TypeScript conventions reference.

Run `bun run fix:all` to auto-fix lint and format issues.

## Pull Request Process

1. Branch from `main`
2. Make focused changes with tests
3. Run `bun run check` before pushing
4. Use conventional commit messages (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`)
5. Open a PR with a clear description of what and why

Every commit also needs a review stamp: the Review check (shared from [alxjrvs/ci](https://github.com/alxjrvs/ci)) fails a commit without one. With Claude Code, run `/code-review` until it passes, then `bun review-stamp stamp pass`, before you push. Without it, open the PR anyway: a maintainer reviews it and adds the stamp before it merges.

CodeQL may not start on a pull request opened with all its commits already pushed. If the PR stays blocked while every other check is green, look for a missing CodeQL result: it runs on the next push. Push the next real change, never an empty commit.

### Git Hooks (Lefthook)

`bun install` installs the hooks through the root `prepare` script. It skips that when `$CI` is set, so CI runners never install them and a CI `git push` does not run pre-push.

**pre-commit** runs `bun install --frozen-lockfile` first (nothing else runs if it fails), then in parallel: Biome (`check --write` — lint + format, covering `.astro`), `typecheck`, and a codegen check (`gen:check`) when a `.randsum.json` spec changed. A failing step prints its own fix.

**pre-push** is a heavier gauntlet — expect it to take a while. It runs `build` first (nothing else runs if it fails), then in parallel: codegen check (`gen:check`), the full test suite, and `knip`. In a Claude Code session it first refuses a commit with no review stamp, which CI would fail anyway. A failing step prints its own fix. See `lefthook.yml` for the exact config. Do not `--no-verify` past a real failure.

## Releases

Releases are automated via [changesets](https://github.com/changesets/changesets) and npm OIDC Trusted Publishing. Nobody runs a publish command by hand in the normal flow.

1. Add a changeset with your change: `bun run changeset` (writes a markdown file under `.changeset/`).
2. On merge to `main`, the `Release` workflow (`.github/workflows/publish.yml`) runs after CI succeeds. With changesets pending, its `version` job opens or updates a `chore: version packages` PR (applying `bun changeset version` to bump versions and roll per-package `CHANGELOG.md` entries) with `GITHUB_TOKEN`, then approves that PR's CI runs, because `pull_request` runs on a PR pushed with `GITHUB_TOKEN` wait for approval and the PR would never get the required `CI Success` check. If the approval step fails, approve the runs from the PR's merge box. Once that PR is merged, its `publish` job, the only one holding the npm OIDC id-token, publishes the changed packages and pushes a `name@version` tag and GitHub release for each.
3. Publishing runs `bun run publish`: `bun run build`, then `bun scripts/publish.ts`. There is no `check` or size step there, because Release runs only after CI passed on that commit. The script packs each package with `bun pm pack` (resolving `workspace:~` to a real semver range) and publishes the tarball with `npm publish`. In CI, auth is npm Trusted Publishing (no `NPM_TOKEN`) and `--provenance` attests the build.

**npm version in Release:** the `publish` job sets up Node 24, which bundles npm >= 11.5.1, the minimum Trusted Publishing and provenance need.

**Trusted publisher per package:** every published package needs its own Trusted Publisher entry on npmjs.com (package Settings → Trusted Publisher → GitHub Actions, repository `RANDSUM/randsum`, workflow `publish.yml`). A brand-new package cannot have one until it exists on the registry, so its first release is a local `bun scripts/publish.ts --otp=<CODE>` run by the owner.

**`workspace:~` warning:** never run a bare `npm publish` from a package directory. npm ships the literal `workspace:~` string, which consumers cannot resolve. Publishing always goes through `scripts/publish.ts`.

**Local fallback (rare):** `bun scripts/publish.ts --otp=<CODE>` (the npm account has 2FA set to `auth-and-writes`), optionally with `--dry-run`. Local runs omit `--provenance`. Publish order is fixed in the script: `@randsum/roller` → `@randsum/games` → `@randsum/mcp` → `@randsum/discord`. `@randsum/notation-spec` and `@randsum/ui` are released from their own repositories, github.com/RANDSUM/notation-spec and github.com/RANDSUM/ui.

### Versioning

Every RANDSUM npm package shares its major and minor version; only the patch differs, so 11.2.3 of one package goes with 11.2.0 of another. The four published here (`@randsum/roller`, `@randsum/games`, `@randsum/mcp`, `@randsum/discord`) are one **linked** group in `.changeset/config.json`, and `version:packages` first runs `scripts/lockstep-minor.ts`, which adds a changeset raising all four whenever any pending changeset is a minor or a major, so they land on one `<major>.<minor>.0`. A patch releases only what it names. `@randsum/mcp` bundles roller, games and ui as devDependencies, which never trigger a release on their own, so a changeset that releases roller or games must release mcp too. `bun run check:changesets` fails when that is missing, when the linked group stops holding exactly the published packages, when a `fixed` group comes back, when the packages' majors and minors differ, or when a changeset names a package this repo does not publish. `@randsum/ui` follows each minor from github.com/RANDSUM/ui, where its version check, run with `--fix`, moves it; a UI feature that needs a minor starts with a minor changeset here. `updateInternalDependencies` is `minor`, so a minor or major bump updates dependents' `workspace:~` ranges; patch bumps stay local. Every `private: true` workspace (site, discord-bot, api) is skipped by `privatePackages: { version: false, tag: false }`.

## Resources

- [GitHub Issues](https://github.com/RANDSUM/randsum/issues) -- bugs and feature requests
- [Project Board](https://github.com/orgs/RANDSUM/projects/2/views/1) -- roadmap and priorities
- [RANDSUM Dice Notation (RDN) Specification](https://notation.randsum.dev/) -- the formal spec for dice notation syntax
- [Architecture Decisions](docs/adr/) -- key design decisions and rationale
