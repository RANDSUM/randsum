<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/RANDSUM/randsum/main/apps/site/public/brand/randsum-mark-knockout-light.svg">
    <img width="96" height="96" src="https://raw.githubusercontent.com/RANDSUM/randsum/main/apps/site/public/brand/randsum-mark-knockout.svg" alt="RANDSUM: a die whose pips spell R">
  </picture>
  <h1>RANDSUM</h1>
  <p><strong>Throw Dice, Not Exceptions.</strong></p>
  <p>A zero-dependency TypeScript dice engine, with ready-made game rules, Web Components, a public API and an open notation spec.</p>

[![npm](https://img.shields.io/npm/v/@randsum/roller)](https://www.npmjs.com/package/@randsum/roller)
[![CI](https://github.com/RANDSUM/randsum/actions/workflows/ci.yml/badge.svg)](https://github.com/RANDSUM/randsum/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@randsum/roller)](https://github.com/RANDSUM/randsum/blob/main/LICENSE)
[![RDN Level 4](https://notation.randsum.dev/badges/v0.9.0/level-4.svg)](https://notation.randsum.dev/conformance/)

[Docs](https://randsum.dev) · [Notation spec](https://notation.randsum.dev/) · [Roller app](https://app.randsum.dev/) · [Releases](https://github.com/RANDSUM/randsum/releases)

</div>

Built on **[the Butter Stack](https://alxjrvs.github.io/butter/)** — Bun · Unified workspace · TypeScript · TanStack · Edge-deployed · React.

## Monorepo structure

This repository contains multiple packages and applications for dice rolling and tabletop RPG mechanics:

### Core packages (published to npm)

- **[@randsum/roller](packages/roller)** - Zero-dependency dice rolling engine with built-in notation parsing and validation
- **[@randsum/games](packages/games)** - TTRPG game packages with subpath exports per system:
  - `@randsum/games/blades` - Blades in the Dark
  - `@randsum/games/daggerheart` - Daggerheart
  - `@randsum/games/fate` - Fate Core
  - `@randsum/games/fifth` - D&D 5th Edition
  - `@randsum/games/pbta` - Powered by the Apocalypse
  - `@randsum/games/root-rpg` - Root RPG
  - `@randsum/games/salvageunion` - Salvage Union

- **[@randsum/ui](packages/ui)** - the roller as Lit Web Components in three sizes (max, compact, mini), with React, Vue and React Native wrappers and every part importable on its own
- **[@randsum/discord](packages/discord)** - a Discord dice bot kit for Cloudflare Workers, with slash commands made from any game's spec and a starter template

### Applications (private)

- **[@randsum/discord-bot](apps/discord-bot)** - Discord bot for dice rolling
- **[@randsum/site](apps/site)** - Documentation site built with Astro + Starlight ([randsum.dev](https://randsum.dev)), including the RANDSUM Dice Notation specification ([notation.randsum.dev](https://notation.randsum.dev/))

### For AI agents

Give Claude or any other agent the real engine instead of made-up numbers. Every option is on [randsum.dev/tools/agents](https://randsum.dev/tools/agents/).

- **[Claude Code plugin](plugins/randsum)** - Skills for rolling, coding with RANDSUM, probability and game specs, a `/roll` command, and the MCP server bundled:
  ```
  /plugin marketplace add RANDSUM/randsum
  /plugin install randsum@randsum
  ```
- **[@randsum/mcp](packages/mcp)** - MCP server with `roll`, `validate` and `roll_game` tools, hosted at `https://api.randsum.dev/mcp` (add it as a Claude connector, or `claude mcp add --transport http randsum https://api.randsum.dev/mcp`) or run locally: `bunx -y @randsum/mcp`
- **[RANDSUM API](https://randsum.dev/api/introduction/)** - public REST API at `https://api.randsum.dev/v1`: roll notation, roll for game systems, draw random integers

## Quick example

```typescript
import { roll } from "@randsum/roller"

// Argument types: number, notation string, or options object
roll(20) // Number: 1d20 (returns 1-20)
roll("1d20") // Notation: same as above
roll({ sides: 20, quantity: 1 }) // Object: same as above

// Complex dice notation
roll("4d6L") // Roll 4d6, drop lowest

// Options object (equivalent to 4d6L)
roll({ sides: 6, quantity: 4, modifiers: { drop: { lowest: 1 } } })

// Advantage and disadvantage
roll("2d20L") // Roll with advantage (2d20, drop lowest)
roll("2d20H") // Roll with disadvantage (2d20, drop highest)

// Multiple arguments: combine rolls
roll("1d20+5", "2d6+3") // Attack roll + damage roll

roll("4d6LR{<3}") // Roll 4d6, drop lowest, reroll below 3
```

## Development

This monorepo uses [Bun](https://bun.sh) for package management, building, and task execution.

### Getting started

```bash
# Clone the repository
git clone https://github.com/RANDSUM/randsum.git
cd randsum

# Install dependencies for all packages
bun install

# Build all packages (roller is built first, then others)
bun run build

# Run tests
bun run test

# Run type checks
bun run typecheck

# Lint and format
bun run lint
bun run format
```

### Monorepo workflow

Bun's workspace features handle tasks across all packages with automatic dependency management:

**Global Tasks** (run across all packages):

- `bun run build` - Build all packages in dependency order (roller first, then others)
- `bun run test` - Run all tests
- `bun run lint` - Run Biome lint across the monorepo
- `bun run typecheck` - Run TypeScript checks for all packages and scripts/
- `bun run check` - Run `biome ci .` and the scripts/ typecheck, then every package check (build, typecheck, test)
- `bun run fix:all` - Run Biome with auto-fix and format code
- `bun run format` - Format code using Biome

**Package-Specific Tasks**:

```bash
bun run --filter @randsum/roller test      # Run tests for @randsum/roller only
bun run --filter @randsum/games build      # Build @randsum/games only
```

**Site-Specific Tasks**:

```bash
bun run site:build    # Build the documentation site
bun run site:dev      # Start the documentation site dev server
```

Bun automatically handles inter-package dependencies through workspace linking, ensuring packages are built in the correct order.

## Documentation

### Key resources

- [RANDSUM Dice Notation (RDN) Specification](https://notation.randsum.dev/) - Formal spec for dice notation syntax
- [Documentation](https://randsum.dev)
- [Sophie's Dice Notation](https://sophiehoulden.com/dice/documentation/notation.html) - a great dice notation guide that helped me along the way
- [\_why's poignant guide to ruby](https://poignant.guide/) - \_why not?

### Deployment & operations

The documentation site (`@randsum/site`) is deployed to **Cloudflare Workers**, configured via
`apps/site/wrangler.jsonc` and deployed automatically on push to main. For the full operational
runbook — every app's host, deploy, restart, token rotation, and per-platform rollback/DR
steps — see [`docs/operations.md`](docs/operations.md).

---

## Roadmap and community

RANDSUM is actively evolving. Track in-flight epics on the [public project board](https://github.com/orgs/RANDSUM/projects/2/views/1) — published packages, upcoming game systems (Pathfinder 2e, Ironsworn), the typed notation template literal layer, and the dice mechanic spec format are all queued there.

- **Discord bot:** [randsum.dev/tools/discord-bot](https://randsum.dev/tools/discord-bot/)
- **Issues & ideas:** [GitHub Issues](https://github.com/RANDSUM/randsum/issues)
- **Open PRs:** see [`CONTRIBUTING.md`](CONTRIBUTING.md) for the dev loop

---

## Why did you make this?

Sometime around 2012, I decided I wanted to learn to program. I had installed ruby on the best laptop six-hundred dollars could buy, set to make a dice roller as an easy first project.

I spent an easy 30 minutes trying to figure out how to make `rand(n)` return `1...n` instead of `0...(n-1)`.

When I found the answer, I laughed and laughed. I've been chasing that high ever since.

---

## LLM statement

Though this project predates the existence of Large learning machines by a clean decade, since their popularization I have used LLM (so-called "AI") tools while making this library. I've used a collection of different tools or models - I prefer the Claude collection of models, though I've played with a lot of it. I spent a lot of time with Augment, then Cursor, now I dance between Claude and Cursor and staring in the mirror wondering what happened.

Is the use of this profane? Is my work perma-tainted? I don't know. The type-ahead (powered by LLM's) suggests I say "I am not ashamed", and so I remain comforted that it is not yet able to accurately imitate my mind.

You will find the extent of my comfort with these tools in this project, for it is the closest thing I have on this earth to a life's work, with programming ("what the machines do for me") is the closest thing I have to a craft. One grandfather was an engineer, the other a bricklayer. In my career thus far, I have been blessed to be some combination of both.

> You can be grateful for the efficiency and still mourn what it cost. You can use the tools every day and still feel the weight of what they’ve changed about your craft, your career, your sense of what it means to be good at this.The code was never the point, maybe. But for a lot of us, it felt like it was. And that feeling doesn’t just disappear because the tools got better.

- Dave Kiss, [Stop Calling it Vibe Coding](https://davekiss.com/blog/agentic-coding/)

---

<div align="center">
Made by <a href="https://github.com/RANDSUM">RANDSUM</a>
</div>
