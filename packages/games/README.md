<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/RANDSUM/randsum/main/apps/site/public/brand/randsum-mark-knockout-light.svg">
    <img width="64" height="64" src="https://raw.githubusercontent.com/RANDSUM/randsum/main/apps/site/public/brand/randsum-mark-knockout.svg" alt="RANDSUM: a die whose pips spell R">
  </picture>
  <h1>@randsum/games</h1>

[![npm](https://img.shields.io/npm/v/@randsum/games)](https://www.npmjs.com/package/@randsum/games)
[![CI](https://github.com/RANDSUM/randsum/actions/workflows/ci.yml/badge.svg)](https://github.com/RANDSUM/randsum/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@randsum/roller)](https://github.com/RANDSUM/randsum/blob/main/LICENSE)

[Docs](https://randsum.dev/games/introduction/) · [Releases](https://github.com/RANDSUM/randsum/releases)

</div>

TTRPG game packages for the RANDSUM dice ecosystem. Each game subpath wraps [@randsum/roller](https://www.npmjs.com/package/@randsum/roller) with game-specific input validation, roll configuration, and result interpretation.

ESM-only. The only dependency is `@randsum/roller`, which is **[RDN Level 4 (Full) Conformant](https://notation.randsum.dev/)**. Game subpaths never depend on each other.

## Install

```bash
bun add @randsum/games
# or
npm install @randsum/games
```

## Available Games

| Subpath                       | Game System               | Dice              |
| ----------------------------- | ------------------------- | ----------------- |
| `@randsum/games/blades`       | Blades in the Dark        | 0-10d6 pool       |
| `@randsum/games/daggerheart`  | Daggerheart               | 2d12 Hope + Fear  |
| `@randsum/games/fate`         | Fate Core                 | 4dF + modifier    |
| `@randsum/games/fifth`        | D&D 5th Edition           | 1d20 + modifier   |
| `@randsum/games/pbta`         | Powered by the Apocalypse | 2d6 + stat        |
| `@randsum/games/root-rpg`     | Root RPG                  | 2d6 + bonus       |
| `@randsum/games/salvageunion` | Salvage Union             | 1d20 table lookup |

## Usage

```typescript
import { roll } from "@randsum/games/blades"

const { result } = roll(3)
// result: 'critical' | 'success' | 'partial' | 'failure'
```

```typescript
import { roll } from "@randsum/games/fifth"

const { result } = roll({ modifier: 5, rollingWith: "Advantage" })
// result: number (d20 + modifier)
```

```typescript
import { roll } from "@randsum/games/fate"

const { result } = roll({ modifier: 2 })
// result: ladder rung, e.g. 'average' | 'fair' | 'good' | 'great' | 'superb' | ...
```

```typescript
import { roll } from "@randsum/games/pbta"

const { result } = roll({ stat: 2 })
// result: 'strong_hit' | 'weak_hit' | 'miss'
```

```typescript
import { roll } from "@randsum/games/daggerheart"

const { result } = roll({ modifier: 3 })
// result: 'hope' | 'fear' | 'critical_hope'
```

```typescript
import { roll } from "@randsum/games/root-rpg"

const { result } = roll({ bonus: 2 })
// result: 'strong_hit' | 'weak_hit' | 'miss'
```

```typescript
import { loadTables, roll } from "@randsum/games/salvageunion"

// The tables are salvageunion.io's: fetch them once, pass them to each roll
const tables = await loadTables()
const { result } = roll({ tableName: "Core Mechanic", tables })
// result: { key, label, description, table, tableName, roll }
```

## Error Handling

Game subpaths throw `ValidationError` (from `@randsum/roller`) for numeric input that is out of range, not an integer or not finite, and `SchemaError` for game-specific problems such as an invalid enum value or table name:

```typescript
import { roll, SchemaError } from "@randsum/games/fifth"
import { ValidationError } from "@randsum/roller"

try {
  roll({ modifier: Infinity })
} catch (error) {
  if (error instanceof ValidationError) {
    console.log(error.code) // 'VALIDATION_ERROR'
  } else if (error instanceof SchemaError) {
    console.log(error.code) // e.g. 'INVALID_INPUT_TYPE'
  }
}
```

## Type Exports

Each subpath exports its own game-specific result type (e.g. `BladesRollResult`,
`FateRollResult`, `FifthRollResult`) plus the shared types:

- `GameRollResult`: the full return type from `roll()`
- `RollRecord`: raw dice data from the core roller
- `SchemaErrorCode`: union type of error codes

and the value:

- `SchemaError`: error class thrown on invalid input

```typescript
import { roll, SchemaError } from "@randsum/games/blades"
import type { BladesRollResult, GameRollResult, RollRecord } from "@randsum/games/blades"
```

The salvageunion subpath ships no table data. It also exports `TABLES_URL` (where
salvageunion.io publishes the tables), `loadTables()` (fetches them) and
`tableNames()`.

## Tables

`@randsum/games/tables` rolls on a table your app owns: RANDSUM throws the dice and finds the row, and the rows stay your data.

```typescript
import { rollColumnsTable, rollTable } from "@randsum/games/tables"

rollTable({ "1": "Cascade", "2-10": "Setback", "11-20": "Success" }) // one d20
rollTable(loot, { dice: '3d12' })                                      // summed dice
rollColumnsTable(callsigns)                                            // column, then row
```

A roll that lands on no row returns `kind: "none"`. Every call takes `randomFn` for seeded rolls.

## Schema

The `@randsum/games/schema` subpath exposes the validator and code generator for
the `.randsum.json` spec files used to code-generate game packages:

```typescript
import {
  validateSpec,
  resolveExternalRefs,
  generateCode,
  specToFilename,
  lookupByRange,
  SchemaError
} from "@randsum/games/schema"
```

It also exports the spec types (`RandSumSpec`, `ValidationResult`, `SpecValidationIssue`,
`SchemaErrorCode`, and the spec-section types).

## Documentation

Full documentation at [randsum.dev](https://randsum.dev/games/introduction/).

## License

MIT
