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
[![RDN Level 4](https://notation.randsum.dev/badges/v0.11.0/level-4.svg)](https://notation.randsum.dev/conformance/)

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

// Number, notation string, or options object
roll(20) // 1d20
roll("4d6L") // 4d6, drop lowest
roll({ sides: 6, quantity: 4, modifiers: { drop: { lowest: 1 } } }) // same as 4d6L

// Combine multiple arguments into one total
roll("1d6+3", "3d6") // weapon + sneak attack, one total

// Custom RNG — RollConfig must be the LAST argument
roll("4d6L", { randomFn: myRandom })
```

## API

### `roll(...args)`

Accepts one or more roll arguments (a number, a notation string, or an options
object), optionally followed by a `RollConfig` (`{ randomFn }`) as the **last**
argument. Returns a `RollerRollResult`:

```typescript
const result = roll("2d6+3")

result.total // number — combined total after all modifiers
result.values // (number | T)[] — individual die values (3, 5, ...)
result.rolls // RollRecord[] — full per-pool records with modifier history
```

`values` is honest about what was rolled: numeric pools contribute actual
numbers, and custom-faced dice (`{ sides: ['+', '-', ' '] }`) contribute their
actual face values (`T`).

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

### Validation and conversion

```typescript
import {
  validateNotation, // (s: string) => ValidationResult — detailed result/errors
  isDiceNotation, // (s: string) => s is DiceNotation — type guard
  notation, // (s: string) => DiceNotation — assert valid or throw NotationParseError
  notationToOptions, // notation -> RollOptions
  optionsToNotation, // RollOptions -> notation string
  optionsToDescription, // RollOptions -> human-readable text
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
not `4d6+2L`. An options object's
modifiers run in its key order, with the same rule. See the
[RANDSUM Dice Notation Specification](https://notation.randsum.dev/) for the
complete reference, taxonomy, conformance levels, and modifier pipeline.

All of these functions — `isDiceNotation`, `validateNotation`,
`notationToOptions`, `tokenize`, and `roll()` itself — are views over a single
cursor-based lexer. Validation, tokenization, options conversion, and rolling
therefore always agree on what a string means; `validateNotation` errors report
the exact character offset that failed, and special dice (`4dF`, `d{fire,ice}`,
`3DD6`, `g6`, `z6`) keep their face semantics through `notationToOptions` rather
than degrading to plain numeric pools.

## Subpath exports

The package exposes focused subpaths so you can import only what you need:

| Subpath                    | Provides                                                                |
| -------------------------- | ----------------------------------------------------------------------- |
| `@randsum/roller`          | Barrel — `roll`, validation, conversion, errors, types                  |
| `@randsum/roller/roll`     | `roll` only                                                             |
| `@randsum/roller/errors`   | Error classes and `ERROR_CODES`                                         |
| `@randsum/roller/validate` | `validateNotation`, `isDiceNotation`, `notation`, numeric validators    |
| `@randsum/roller/tokenize` | `tokenize` — notation tokenizer, no roll engine                         |
| `@randsum/roller/docs`     | Static notation/modifier documentation data                             |
| `@randsum/roller/trace`    | Turn a `RollRecord` into a step-by-step display trace                   |
| `@randsum/roller/random`   | `createSeededRandom`, `createQueueRandom` — deterministic RNG factories |
| `@randsum/roller/results`  | `removedDice`, `wordFaces`, `diceMaximum`, `exceedsLimits`, `cappedRandom` — readings and size limits |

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

**`@randsum/roller/trace`** — transform a `RollRecord` (from `roll().rolls[n]`)
into an ordered array of display steps.

```typescript
import { traceRoll, formatAsMath } from "@randsum/roller/trace"
import type { RollTraceStep } from "@randsum/roller/trace"

const result = roll("4d6L")
const steps = traceRoll(result.rolls[0]!)

formatAsMath([3, 4, 5]) // "3 + 4 + 5"
formatAsMath([3, 4, 5], -1) // "3 + 4 + 5 - 1"
```

`RollTraceStep` is a discriminated union on `kind`: `'rolls' | 'divider' | 'arithmetic' | 'finalRolls'`.

**`@randsum/roller/random`** — deterministic RNG factories for reproducible
rolls, seeded tests, and replayable sessions. Pass the result as `randomFn`.

```typescript
import { roll } from "@randsum/roller/roll"
import { createSeededRandom, createQueueRandom } from "@randsum/roller/random"

// Same seed → same sequence (negative seeds are normalized to valid faces).
roll("1d20", { randomFn: createSeededRandom(42) })

// Replay an exact sequence of die values.
roll("3d6", { randomFn: createQueueRandom({ sides: 6, rolls: [3, 5, 2] }) })
```

**`@randsum/roller/results`** — plain readings of a roll, and the size limits a
public surface (a bot, an API) puts on notation.

```typescript
import { cappedRandom, diceMaximum, exceedsLimits, removedDice } from "@randsum/roller/results"

const [pool] = roll("4d6L").rolls
removedDice(pool!) // [2]: the dropped die, beside pool.rolls (the dice that count)

const damage = roll("2d8+3")
damage.total + diceMaximum(damage) // a critical that adds the dice's maximum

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
