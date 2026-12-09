// <TableRoller>: <randsum-table-roller> for Vue, with a `roll` event and the
// default slot as the button's content. Unstyled: style it with ::part().
import { defineComponent } from 'vue'
import type { DefineSetupFnComponent } from 'vue'
import { renderElement } from '../internal/vue'
import type { RowText, TableRollerResult, TableRows } from '../table-roller'
import '../table-roller'

export type { RowText, TableRollerResult, TableRows } from '../table-roller'

export interface TableRollerProps {
  readonly rows?: TableRows<unknown>
  readonly columns?: TableRows<TableRows<unknown>>
  readonly sides?: number
  readonly quantity?: number
  readonly label?: string
  readonly showRows?: boolean
  readonly disabled?: boolean
  readonly result?: TableRollerResult
  readonly rowText?: (row: unknown) => RowText
  readonly randomFn?: () => number
}

export type TableRollerEmits = {
  roll: (result: TableRollerResult) => true
}

const EMITS: TableRollerEmits = { roll: () => true }

export const TableRoller: DefineSetupFnComponent<TableRollerProps, TableRollerEmits> =
  defineComponent<TableRollerProps, TableRollerEmits>(
    (props: TableRollerProps, { emit, slots }) =>
      () =>
        renderElement(
          'randsum-table-roller',
          { ...props },
          {
            onRandsumTableRoll: (event: CustomEvent<TableRollerResult>) => {
              emit('roll', event.detail)
            }
          },
          slots['default']?.() ?? []
        ),
    {
      name: 'RandsumTableRoller',
      props: [
        'rows',
        'columns',
        'sides',
        'quantity',
        'label',
        'showRows',
        'disabled',
        'result',
        'rowText',
        'randomFn'
      ],
      emits: EMITS
    }
  )
