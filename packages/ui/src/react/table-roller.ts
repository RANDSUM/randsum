// <TableRoller>: <randsum-table-roller> for React. Unstyled: style its parts
// with ::part() (button, result, total, label, value, rows, row, active, key).
import type React from 'react'
import { createElement } from 'react'
import { detail, useElement } from '../internal/react'
import type { RowText, TableRollerResult, TableRows } from '../table-roller'
import '../table-roller'

export type { RowText, TableRollerResult, TableRows } from '../table-roller'

export interface TableRollerProps {
  /** The table: row keys are totals or ranges (`'1'`, `'2-5'`). */
  readonly rows?: TableRows<unknown>
  /** A two-roll table: the first die picks a column, the second a row in it. */
  readonly columns?: TableRows<TableRows<unknown>>
  /** Faces on each die. Defaults to 20. */
  readonly sides?: number
  /** Dice summed per roll. Defaults to 1. */
  readonly quantity?: number
  /** The button's text when there are no children. Defaults to "Roll". */
  readonly label?: string
  /** Lists the rows under the result, the landed one marked. */
  readonly showRows?: boolean
  readonly disabled?: boolean
  /** Shows a roll made elsewhere, or clears it with `undefined` after one was shown. */
  readonly result?: TableRollerResult
  /** How to read a row. Defaults to its `label` and `value` fields. */
  readonly rowText?: (row: unknown) => RowText
  readonly randomFn?: () => number
  /** Fires after each roll. */
  readonly onRoll?: (result: TableRollerResult) => void
  /** The button's content, in place of `label`. */
  readonly children?: React.ReactNode
  readonly className?: string
}

export function TableRoller({
  onRoll,
  children,
  className,
  ...properties
}: TableRollerProps): React.JSX.Element {
  const { ref } = useElement<HTMLElement>(properties, {
    'randsum-table-roll':
      onRoll === undefined ? undefined : event => onRoll(detail<TableRollerResult>(event))
  })
  return createElement('randsum-table-roller', { ref, className }, children)
}
