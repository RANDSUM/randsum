<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/RANDSUM/randsum/main/apps/site/public/brand/randsum-mark-knockout-light.svg">
    <img width="80" height="80" src="https://raw.githubusercontent.com/RANDSUM/randsum/main/apps/site/public/brand/randsum-mark-knockout.svg" alt="RANDSUM: a die whose pips spell R">
  </picture>
  <h1>@randsum/roller</h1>
  <p><strong>Throw Dice, Not Exceptions.</strong></p>

[![npm](https://img.shields.io/npm/v/@randsum/roller)](https://www.npmjs.com/package/@randsum/roller)
[![bundle size](https://img.shields.io/bundlephobia/minzip/@randsum/roller)](https://bundlephobia.com/package/@randsum/roller)
[![CI](https://github.com/RANDSUM/randsum/actions/workflows/ci.yml/badge.svg)](https://github.com/RANDSUM/randsum/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@randsum/roller)](https://github.com/RANDSUM/randsum/blob/main/LICENSE)
[![RDN Level 4](https://notation.randsum.dev/badges/v0.15.0/level-4.svg)](https://notation.randsum.dev/conformance/)

[Docs](https://randsum.dev/roller/introduction/) · [Notation spec](https://notation.randsum.dev/) · [Releases](https://github.com/RANDSUM/randsum/releases)

</div>

A zero-dependency, TypeScript-first dice engine with native notation parsing,
validation, tokenization, and a 19-modifier roll pipeline. ESM-only.
Implements the [RANDSUM Dice Notation (RDN) specification](https://notation.randsum.dev/).

## Installation

```bash
npm install @randsum/roller
# or
bun add @randsum/roller
```

ESM only: the package ships `dist/index.js` and `dist/index.d.ts`, with no CommonJS
build. `require()` works from Node 20.19, which can load ESM that way. On older
Node, use `import()` or a bundler.

## Usage

```typescript
import { roll } from "@randsum/roller"

// Notation, or a number of sides
roll(20) // 1d20
roll("4d6L") // 4d6, drop lowest
roll(`${4}d6L+${2}`) // notation built from values

// Combine multiple arguments into one total
roll("1d6+3", "3d6") // weapon + sneak attack, one total

// Custom RNG — RollConfig must be the LAST argument
roll("4d6L", { randomFn: myRandom })
```

## API

### `roll(...args)`

Accepts one or more roll arguments (a number of sides or a notation string),
optionally followed by a `RollConfig` (`{ randomFn }`) as the **last**
argument. Returns a `RollerRollResult`:

```typescript
const result = roll("2d6+3")

result.total // number | null — combined total after all modifiers
result.values // (number | T)[] — individual die values (3, 5, ...)
result.rolls // RollRecord[] — one record per die expression, with its steps
result.expressions // RollExpression[] — the whole notation as it ran
```

`values` is honest about what was rolled: numeric pools contribute actual
numbers, and dice with string faces (`2d{hit,miss}`) contribute the faces
themselves. String faces have no sum, so their `total` is `null` (RDN 4.2).

`rolls` is per die expression: each record holds its dice and the arithmetic
written on it alone, with its sign in `parameters.arithmetic` (`1d8-1d4+2` is
`1d8+2`, added, and `1d4`, subtracted). Arithmetic between die expressions
(`1d6*1d6`, `(1d8+4)*2`, a pool group) is only in `expressions`, the complete
record of how the dice reached the total.

`roll()` throws on invalid input. Catch `RandsumError` (the base class) to handle
every RANDSUM error, or catch a subclass for specific handling:

```typescript
import { roll, RandsumError } from "@randsum/roller"

try {
  const result = roll(userInput)
  console.log(result.total)
} catch (e) {
  if (e instanceof RandsumError) {
    console.error(e.message)
  }
}
```

### Error types

All extend `RandsumError`:

```typescript
import {
  RandsumError, // base — catch this to handle any RANDSUM error
  NotationParseError, // unparseable notation (carries an optional `suggestion`)
  ModifierError, // a modifier failed to apply
  ValidationError, // input validation failed
  RollError // roll execution failed
} from "@randsum/roller"
```

### Validation

```typescript
import {
  validateNotation, // (s: string) => ValidationResult — detailed result/errors
  isDiceNotation, // (s: string) => s is DiceNotation — type guard
  notation, // (s: string) => DiceNotation — assert valid or throw NotationParseError
  suggestNotationFix // (s: string) => string | undefined — suggest a correction
} from "@randsum/roller"
```

### RDN reference

| Notation      | Description                                        |
| ------------- | -------------------------------------------------- |
| `4d6`         | Roll 4 six-sided dice                              |
| `d20`         | Bare `dN` — quantity omitted, equivalent to `1d20` |
| `4d6+2`       | Add 2 to the total                                 |
| `4d6L`        | Drop lowest                                        |
| `4d6H`        | Drop highest                                       |
| `4d6!`        | Exploding dice                                     |
| `4d6R{<3}`    | Reroll values below 3                              |
| `4d6R{<3}!`   | Reroll below 3, then explode                       |
| `4d6U`        | Unique rolls only                                  |
| `4d20C{>18}`  | Cap values above 18                                |
| `d%`          | Percentile (1d100)                                 |
| `4dF`         | Four Fate dice (-4 to +4)                          |
| `2d6+3[fire]` | Annotated roll                                     |

Modifiers run in the order they are written, except that every modifier on the
dice runs before any modifier on the total: `4d6L!` drops and then explodes,
`4d6!L` explodes and then drops. Arithmetic is written last: `4d6L+2`,
not `4d6+2L`. See the
[RANDSUM Dice Notation Specification](https://notation.randsum.dev/) for the
complete reference, taxonomy, conformance levels, and modifier pipeline.

All of these functions — `isDiceNotation`, `validateNotation`,
`tokenize`, and `roll()` itself — read notation through one lexer, built from
the spec's lexicon. Validation, tokenization and rolling therefore always agree
on what a string means, and `validateNotation` errors report the exact
character offset that failed.

## What a roll returns

Each record in `roll().rolls` describes itself: its `notation`, its
`description` in words, its `parameters` as a plain object (`{ quantity: 4,
sides: 6, modifiers: { drop: { lowest: 1 } }, ... }`), and its `steps`, recorded
as the roll ran: the dice as rolled, each modifier in the order it ran with the
dice it removed and added, then the arithmetic. The result's `draws` are every
face drawn, in order, so a roll can be repeated exactly:

```typescript
import { createReplayRandom } from "@randsum/roller/random"

const first = roll("4d6L+2")
const again = roll("4d6L+2", { randomFn: createReplayRandom(first.draws) }) // same roll
```

## Subpath exports

The package exposes focused subpaths so you can import only what you need:

| Subpath                    | Provides                                                                |
| -------------------------- | ----------------------------------------------------------------------- |
| `@randsum/roller`          | Barrel — `roll`, validation, errors, types                              |
| `@randsum/roller/roll`     | `roll` only                                                             |
| `@randsum/roller/errors`   | Error classes and `ERROR_CODES`                                         |
| `@randsum/roller/validate` | `validateNotation`, `isDiceNotation`, `notation`, numeric validators    |
| `@randsum/roller/tokenize` | `tokenize` — notation tokenizer, no roll engine                         |
| `@randsum/roller/docs`     | Static notation/modifier documentation data                             |
| `@randsum/roller/random`   | `createSeededRandom`, `createReplayRandom` — deterministic RNG factories |
| `@randsum/roller/results`  | `wordFaces`, `exceedsLimits`, `cappedRandom` — readings and size limits |

**`@randsum/roller/tokenize`** — tokenizes notation without pulling in the roll
engine, RNG, or modifier behaviors. Use it in UI components and form validators.

```typescript
import { tokenize } from "@randsum/roller/tokenize"
import type { Token, TokenCategory } from "@randsum/roller/tokenize"
```

**`@randsum/roller/docs`** — static `NotationDoc` data describing every dice type
and modifier. Pure data, safe for any bundling context (browser, Node, edge).

```typescript
import { NOTATION_DOCS, MODIFIER_DOCS, DICE_DOCS } from "@randsum/roller/docs"
import type { NotationDoc } from "@randsum/roller/docs"

const dropLowest = NOTATION_DOCS["L"] // keyed by canonical notation shorthand
```

`NOTATION_DOCS` covers everything; `MODIFIER_DOCS` and `DICE_DOCS` are the
modifier-only and dice-only subsets.

**`@randsum/roller/random`** — deterministic RNG factories for reproducible
rolls, seeded tests, and replayable sessions. Pass the result as `randomFn`.

```typescript
import { roll } from "@randsum/roller/roll"
import { createReplayRandom, createSeededRandom } from "@randsum/roller/random"

// Same seed → same sequence (negative seeds are normalized to valid faces).
roll("1d20", { randomFn: createSeededRandom(42) })

// Replay an exact sequence of faces, such as a result's draws.
roll("3d6", { randomFn: createReplayRandom([3, 5, 2]) })
```

**`@randsum/roller/results`** — plain readings of a roll, and the size limits a
public surface (a bot, an API) puts on notation.

```typescript
import { cappedRandom, exceedsLimits, wordFaces } from "@randsum/roller/results"

const [pool] = roll("2d{fire,ice}").rolls
wordFaces(pool!) // ["ice", "fire"]: what word dice show, in place of a total

exceedsLimits("500d6", { maxDice: 100, maxSides: 1000, maxLength: 40 })
// "At most 100 dice in a pool."
exceedsLimits("100d6x20", { maxTotalDice: 1000, maxPools: 100 })
// "At most 1000 dice in a roll, counting repeats."

// Explosions and rerolls add dice as they happen: this throws a RollError past 10,000
roll("20d6!", { randomFn: cappedRandom(10_000) })
```

The default generator is `Math.random`, which is fine for games but is not
cryptographically secure. Pass your own `randomFn` when that matters.

## Related packages

Game packages wrap this engine with system-specific interpretation:

- [@randsum/games/blades](../games) — Blades in the Dark
- [@randsum/games/daggerheart](../games) — Daggerheart
- [@randsum/games/fifth](../games) — D&D 5th Edition
- [@randsum/games/root-rpg](../games) — Root RPG
- [@randsum/games/salvageunion](../games) — Salvage Union
- [@randsum/games/pbta](../games) — Powered by the Apocalypse

<div align="center">
Made with 👹 by <a href="https://github.com/RANDSUM">RANDSUM</a>
</div>
