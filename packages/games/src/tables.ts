// The ./tables subpath: roll on a table the caller owns. RANDSUM rolls the dice
// and finds the row; the rows, and their text, stay the app's own data.
import type { RollArgument, RollRecord } from '@randsum/roller'
import type { GameRollOptions } from './types'
import { gameRoll } from './lib/rollOptions'

/**
 * A table's rows by the totals they cover: `'1'`, `'2-5'`, `'11-19'`, `'20'`.
 * Keys that are not a number or a range (a `type` tag, say) are ignored, so a
 * table object can carry its own metadata.
 */
export type TableRows<TRow> = Readonly<Record<string, TRow>>

export interface RollTableOptions extends GameRollOptions {
  /** The dice the table is rolled with, as notation (`'3d6'`). Default: `'1d20'`. */
  readonly dice?: RollArgument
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
 * as `'3d12'` for a summed table) and find the row the total lands on. Dice
 * with string faces have no total, so they throw a `SchemaError`.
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
  const log = gameRoll(options)
  const r = log.roll(options?.dice ?? '1d20')
  const total = log.total(r)
  const dice = r.rolls.flatMap(record => record.rolls)
  const found = findRow(rows, total)
  return found === undefined
    ? { kind: 'none', total, dice, rolls: r.rolls }
    : { kind: 'row', total, dice, key: found.key, row: found.row, rolls: r.rolls }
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
  const dice = options?.dice ?? '1d20'
  const log = gameRoll(options)
  const first = log.roll(dice)
  const firstTotal = log.total(first)
  const column = findRow(columns, firstTotal)
  if (column === undefined) {
    return {
      kind: 'none',
      column: { total: firstTotal, key: undefined },
      entry: undefined,
      rolls: first.rolls
    }
  }
  const second = log.roll(dice)
  const secondTotal = log.total(second)
  const rolls = [...first.rolls, ...second.rolls]
  const entry = findRow(column.row, secondTotal)
  if (entry === undefined) {
    return {
      kind: 'none',
      column: { total: firstTotal, key: column.key },
      entry: { total: secondTotal, key: undefined },
      rolls
    }
  }
  return {
    kind: 'row',
    column: { total: firstTotal, key: column.key },
    entry: { total: secondTotal, key: entry.key },
    row: entry.row,
    rolls
  }
}

export type { GameRollOptions }
