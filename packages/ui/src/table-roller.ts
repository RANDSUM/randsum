// <randsum-table-roller>: rolls on a table the page owns and shows the row it
// landed on. Unstyled: it ships no RANDSUM look, only `part`s to style with
// ::part(), so each site keeps its own design.
import type {
  ColumnsRollResult,
  RollTableOptions,
  TableRollResult,
  TableRows
} from '@randsum/games/tables'
import { rollColumnsTable, rollTable, rowBounds } from '@randsum/games/tables'
import { css, html, LitElement, nothing } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import { define, freshShadowRoot } from './internal/element'

export type { ColumnsRollResult, TableRollResult, TableRows } from '@randsum/games/tables'

/** What one roll on the table came to: the event detail and the `result` property. */
export type TableRollerResult = TableRollResult<unknown> | ColumnsRollResult<unknown>

export type RandsumTableRollEvent = CustomEvent<TableRollerResult>

/** How a row reads: a heading and its text. */
export interface RowText {
  readonly label?: string | undefined
  readonly value?: string | undefined
}

/** A row's text: `{ label, value }` rows read as they are, a string is its own label. */
export function defaultRowText(row: unknown): RowText {
  if (typeof row === 'string') return { label: row }
  if (typeof row !== 'object' || row === null) return {}
  const label = 'label' in row && typeof row.label === 'string' ? row.label : undefined
  const value = 'value' in row && typeof row.value === 'string' ? row.value : undefined
  return { label, value }
}

export class RandsumTableRoller extends LitElement {
  // Layout only, so the element is a block; every look is the page's to give.
  static override styles: CSSResultGroup = css`
    :host {
      display: block;
    }
    :host([hidden]) {
      display: none;
    }
  `

  static override properties: PropertyDeclarations = {
    rows: { type: Object },
    columns: { type: Object },
    sides: { type: Number },
    quantity: { type: Number },
    label: { type: String },
    showRows: { type: Boolean, attribute: 'show-rows' },
    disabled: { type: Boolean, reflect: true },
    result: { attribute: false },
    rowText: { attribute: false },
    randomFn: { attribute: false }
  }

  /** The table: row keys are totals or ranges (`'1'`, `'2-5'`). */
  declare rows: TableRows<unknown> | undefined
  /** A two-roll table: the first die picks a column, the second a row in it. Wins over `rows`. */
  declare columns: TableRows<TableRows<unknown>> | undefined
  /** Faces on each die. Defaults to 20. */
  declare sides: number
  /** Dice summed per roll. Defaults to 1. */
  declare quantity: number
  /** The button's text, when no content is slotted. Defaults to "Roll". */
  declare label: string
  /** Lists the rows under the result, the landed one marked. Flat tables only. */
  declare showRows: boolean
  declare disabled: boolean
  /** The last roll. Set it to show a roll made elsewhere; clear it to reset. */
  declare result: TableRollerResult | undefined
  /** How to read a row. Defaults to `{ label, value }` fields, or a plain string. */
  declare rowText: (row: unknown) => RowText
  /** Replaces Math.random for every die (seeded play, tests). */
  declare randomFn: (() => number) | undefined

  constructor() {
    super()
    this.sides = 20
    this.quantity = 1
    this.label = 'Roll'
    this.showRows = false
    this.disabled = false
    this.rowText = defaultRowText
  }

  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    freshShadowRoot(this)
    return super.createRenderRoot()
  }

  /** Rolls once, shows the row and fires `randsum-table-roll`. Undefined without a table. */
  roll(): TableRollerResult | undefined {
    const options: RollTableOptions = {
      dice: { sides: this.sides, quantity: this.quantity },
      ...(this.randomFn === undefined ? {} : { randomFn: this.randomFn })
    }
    const result =
      this.columns !== undefined
        ? rollColumnsTable(this.columns, options)
        : this.rows !== undefined
          ? rollTable(this.rows, options)
          : undefined
    if (result === undefined) return undefined
    this.result = result
    this.dispatchEvent(
      new CustomEvent('randsum-table-roll', { detail: result, bubbles: true, composed: true })
    )
    return result
  }

  protected override render(): TemplateResult {
    const empty = this.rows === undefined && this.columns === undefined
    return html`<button
        part="button"
        type="button"
        ?disabled=${this.disabled || empty}
        @click=${() => this.roll()}
      >
        <slot>${this.label}</slot>
      </button>
      <div part="result" aria-live="polite">${this.#renderResult()}</div>
      ${this.showRows && this.columns === undefined ? this.#renderRows() : nothing}`
  }

  #renderResult(): unknown {
    const result = this.result
    if (result === undefined) return nothing
    const totals = 'column' in result ? this.#columnTotals(result) : String(result.total)
    if (result.kind === 'none') {
      return html`<span part="total">${totals}</span> <span part="none">No row</span>`
    }
    const { label, value } = this.rowText(result.row)
    return html`<span part="total">${totals}</span>
      ${label === undefined ? nothing : html`<span part="label">${label}</span>`}
      ${value === undefined ? nothing : html`<span part="value">${value}</span>`}`
  }

  #columnTotals(result: ColumnsRollResult<unknown>): string {
    return result.entry === undefined
      ? String(result.column.total)
      : `${String(result.column.total)} · ${String(result.entry.total)}`
  }

  #renderRows(): unknown {
    const rows = this.rows
    if (rows === undefined) return nothing
    const landed =
      this.result !== undefined && this.result.kind === 'row' && 'key' in this.result
        ? this.result.key
        : undefined
    // Object keys list integer-like keys ('20') before ranges ('1-5'), so rows
    // are put back in table order, and keys that are not totals are left out.
    const ordered = Object.entries(rows).flatMap(([key, row]) => {
      const bounds = rowBounds(key)
      return bounds === undefined ? [] : [{ key, row, min: bounds.min }]
    })
    ordered.sort((a, b) => a.min - b.min)
    return html`<ol part="rows" aria-label="Rows">
      ${ordered.map(({ key, row }) => {
        const { label, value } = this.rowText(row)
        const active = key === landed
        return html`<li part=${active ? 'row active' : 'row'} aria-current=${active ? 'true' : nothing}>
          <span part="key">${key}</span>
          ${label === undefined ? nothing : html`<span part="label">${label}</span>`}
          ${value === undefined ? nothing : html`<span part="value">${value}</span>`}
        </li>`
      })}
    </ol>`
  }
}

define('randsum-table-roller', RandsumTableRoller)

declare global {
  interface HTMLElementTagNameMap {
    'randsum-table-roller': RandsumTableRoller
  }
  interface HTMLElementEventMap {
    'randsum-table-roll': RandsumTableRollEvent
  }
}
