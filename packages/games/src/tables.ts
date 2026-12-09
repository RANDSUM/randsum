// The ./tables subpath: roll on a table the caller owns. RANDSUM rolls the dice
// and finds the row; the rows, and their text, stay the app's own data.
import { roll as executeRoll } from '@randsum/roller/roll'
import type { RollRecord } from '@randsum/roller'
import type { GameRollOptions } from './types'
import { rollConfig } from './lib/rollOptions'

/**
 * A table's rows by the totals they cover: `'1'`, `'2-5'`, `'11-19'`, `'20'`.
 * Keys that are not a number or a range (a `type` tag, say) are ignored, so a
 * table object can carry its own metadata.
 */
export type TableRows<TRow> = Readonly<Record<string, TRow>>

/** The dice a table is rolled with. Default: one d20. */
export interface TableDice {
  readonly sides: number
  readonly quantity?: number
}

export interface RollTableOptions extends GameRollOptions {
  readonly dice?: TableDice
}

export type TableRollResult<TRow> =
  | {
      readonly kind: 'row'
      readonly total: number
      /** Each die as it fell. */
      readonly dice: readonly number[]
      /** The key of the matched row, as the table spells it: `'11-19'`. */
      readonly key: string
      readonly row: TRow
      readonly rolls: readonly RollRecord[]
    }
  | {
      /** The total matched no row: a sparse table (one that lists only its 20) has no effect here. */
      readonly kind: 'none'
      readonly total: number
      readonly dice: readonly number[]
      readonly rolls: readonly RollRecord[]
    }

const RANGE = /^(-?\d+)(?:\s*[-–]\s*(-?\d+))?$/

/** The bounds a row key covers, or `undefined` when the key is not a total or a range. */
export function rowBounds(key: string): { readonly min: number; readonly max: number } | undefined {
  const match = RANGE.exec(key.trim())
  if (match?.[1] === undefined) return undefined
  const min = Number(match[1])
  const max = match[2] === undefined ? min : Number(match[2])
  return min <= max ? { min, max } : { min: max, max: min }
}

/** The row whose key covers `total`, or `undefined` when none does. */
export function findRow<TRow>(
  rows: TableRows<TRow>,
  total: number
): { readonly key: string; readonly row: TRow } | undefined {
  for (const [key, row] of Object.entries(rows)) {
    const bounds = rowBounds(key)
    if (bounds !== undefined && total >= bounds.min && total <= bounds.max) return { key, row }
  }
  return undefined
}

/**
 * Roll on a table: throw its dice (one d20 unless `dice` says otherwise, such
 * as `{ quantity: 3, sides: 12 }` for a summed table) and find the row the total
 * lands on.
 *
 * @example
 * ```ts
 * import { rollTable } from '@randsum/games/tables'
 *
 * const outcome = rollTable({ '1': 'Cascade', '2-10': 'Setback', '11-20': 'Success' })
 * if (outcome.kind === 'row') console.log(outcome.key, outcome.row)
 * ```
 */
export function rollTable<TRow>(
  rows: TableRows<TRow>,
  options?: RollTableOptions
): TableRollResult<TRow> {
  const sides = options?.dice?.sides ?? 20
  const quantity = options?.dice?.quantity ?? 1
  const r = executeRoll({ sides, quantity }, rollConfig(options))
  const dice = r.rolls.flatMap(record => record.rolls)
  const found = findRow(rows, r.total)
  return found === undefined
    ? { kind: 'none', total: r.total, dice, rolls: r.rolls }
    : { kind: 'row', total: r.total, dice, key: found.key, row: found.row, rolls: r.rolls }
}

export type ColumnsRollResult<TRow> =
  | {
      readonly kind: 'row'
      /** The first roll and the column it picked. */
      readonly column: { readonly total: number; readonly key: string }
      /** The second roll and the row it picked in that column. */
      readonly entry: { readonly total: number; readonly key: string }
      readonly row: TRow
      readonly rolls: readonly RollRecord[]
    }
  | {
      readonly kind: 'none'
      readonly column: { readonly total: number; readonly key: string | undefined }
      readonly entry: { readonly total: number; readonly key: string | undefined } | undefined
      readonly rolls: readonly RollRecord[]
    }

/**
 * Roll on a two-roll table: the first roll picks a column (`'1-4'`, `'5-8'`…),
 * the second a row in it. Each roll uses the same dice (one d20 by default).
 */
export function rollColumnsTable<TRow>(
  columns: TableRows<TableRows<TRow>>,
  options?: RollTableOptions
): ColumnsRollResult<TRow> {
  const sides = options?.dice?.sides ?? 20
  const quantity = options?.dice?.quantity ?? 1
  const first = executeRoll({ sides, quantity }, rollConfig(options))
  const column = findRow(columns, first.total)
  if (column === undefined) {
    return {
      kind: 'none',
      column: { total: first.total, key: undefined },
      entry: undefined,
      rolls: first.rolls
    }
  }
  const second = executeRoll({ sides, quantity }, rollConfig(options))
  const rolls = [...first.rolls, ...second.rolls]
  const entry = findRow(column.row, second.total)
  if (entry === undefined) {
    return {
      kind: 'none',
      column: { total: first.total, key: column.key },
      entry: { total: second.total, key: undefined },
      rolls
    }
  }
  return {
    kind: 'row',
    column: { total: first.total, key: column.key },
    entry: { total: second.total, key: entry.key },
    row: entry.row,
    rolls
  }
}

export type { GameRollOptions }
