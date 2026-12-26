// <randsum-mcp-app>: a RANDSUM roll inside an MCP Apps host, such as Claude.
//
// The RANDSUM MCP server (@randsum/mcp, and the connector at
// api.randsum.dev/mcp) serves dist/mcp-app.html as the ui:// resource of its
// `roll` and `roll_game` tools. The page holds this one element, which speaks
// the MCP Apps protocol to the host frame, shows the server's roll in the
// roller's readout, and rolls again by asking the host to call the same tool.
// Dice always come from the server; the page never rolls on its own.
import { css, html, LitElement, nothing } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, TemplateResult } from 'lit'
import type { RollExpression, RollRecord } from '@randsum/roller'
import type { NotationCheck, RollResult } from './check'
import { define, freshShadowRoot } from './internal/element'
import { gameRollResult } from './internal/game-result'
import { applyHostContext, McpHost } from './internal/mcp-host'
import type { ToolResult } from './internal/mcp-host'
import { readout } from './internal/parts/readout'
import { sheet } from './internal/styles'
import { shownWords } from './internal/words'

export type { RollResult } from './check'

/** Where the server puts each roll's records, for this view only. */
export const RECORDS_META_KEY = 'randsum/records'

/** Where the server puts a roll's expressions, which show how its records reach the total. */
export const EXPRESSIONS_META_KEY = 'randsum/expressions'

type Fields = Readonly<Record<string, unknown>>

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isRecordList(value: unknown): value is readonly RollRecord[] {
  return (
    Array.isArray(value) &&
    value.every(item => isFields(item) && Array.isArray(item['initialRolls']))
  )
}

function isExpressionList(value: unknown): value is readonly RollExpression[] {
  return (
    Array.isArray(value) &&
    value.every(item => isFields(item) && typeof item['kind'] === 'string' && 'value' in item)
  )
}

function text(result: ToolResult): string {
  const block = result.content?.find(item => isFields(item) && item['type'] === 'text')
  return isFields(block) && typeof block['text'] === 'string' ? block['text'] : 'The roll failed.'
}

/** Only the entries of a server's object that are finite numbers. */
function numbersOf(fields: Readonly<Record<string, unknown>>): Readonly<Record<string, number>> {
  return Object.fromEntries(
    Object.entries(fields).flatMap(([key, value]) =>
      typeof value === 'number' && Number.isFinite(value) ? [[key, value] as const] : []
    )
  )
}

/** The server's tool result as the readout's RollResult, or null when it is not a roll. */
export function toRollResult(result: ToolResult): RollResult | null {
  const data = result.structuredContent
  const records = result._meta?.[RECORDS_META_KEY]
  // A roll of word dice (`2d{fire,ice}`) has a null total; anything else is not a roll
  const total = data?.['total']
  if (data === undefined || (typeof total !== 'number' && total !== null)) return null
  const shown = isRecordList(records) ? records : []
  if (typeof data['game'] === 'string') {
    if (total === null) return null
    const announcement = isFields(data['announcement']) ? data['announcement'] : {}
    return gameRollResult(data['game'], {
      total,
      result: data['result'],
      rolls: shown,
      ...(typeof announcement['headline'] === 'string'
        ? { headline: announcement['headline'] }
        : {}),
      ...(isFields(announcement['effects']) ? { effects: numbersOf(announcement['effects']) } : {})
    })
  }
  const expressions = result._meta?.[EXPRESSIONS_META_KEY]
  return {
    total,
    records: shown,
    ...(isExpressionList(expressions) ? { expressions } : {}),
    notation: typeof data['notation'] === 'string' ? data['notation'] : '',
    description: typeof data['description'] === 'string' ? data['description'] : ''
  }
}

type ViewState =
  | { readonly kind: 'waiting'; readonly notation: string }
  | { readonly kind: 'rolled'; readonly result: RollResult }
  | { readonly kind: 'failed'; readonly message: string }

/**
 * Claude's host tokens, where the host sends them, for every structural
 * colour, the font and the radii; the Roller accent stays RANDSUM's. A host
 * that sends none leaves each --rsui-* token unset, so its default applies.
 * The surface is the conversation itself: the card paints no panel of its own.
 */
const hostTokens = css`
  :host {
    display: block;
    --rsui-bg: var(--color-background-primary);
    --rsui-surface: transparent;
    --rsui-raised: var(--color-background-primary);
    --rsui-subtle: var(--color-background-secondary);
    --rsui-border: var(--color-border-tertiary);
    --rsui-border-strong: var(--color-border-primary);
    --rsui-ink: var(--color-text-primary);
    --rsui-muted: var(--color-text-secondary);
    --rsui-faint: var(--color-text-tertiary);
    --rsui-valid: var(--color-text-success);
    --rsui-invalid: var(--color-text-danger);
    --rsui-disabled-bg: var(--color-background-disabled);
    --rsui-disabled-ink: var(--color-text-disabled);
    --rsui-tip-bg: var(--color-background-inverse);
    --rsui-tip-ink: var(--color-text-inverse);
    --rsui-font: var(--font-sans);
    --rsui-font-mono: var(--font-mono);
    --rsui-radius-sm: var(--border-radius-sm);
    --rsui-radius-md: var(--border-radius-md);
    --rsui-radius-lg: var(--border-radius-lg);
    --rsui-radius-xl: var(--border-radius-xl);
  }
`

export class RandsumMcpApp extends LitElement {
  static override styles: CSSResultGroup = [sheet, hostTokens]
  static override properties: PropertyDeclarations = {
    _view: { state: true },
    _busy: { state: true }
  }

  declare _view: ViewState
  declare _busy: boolean

  #host: McpHost | undefined
  readonly #tool: { name: string; args: Fields } = { name: 'roll', args: {} }

  constructor() {
    super()
    this._view = { kind: 'waiting', notation: '' }
    this._busy = false
  }

  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    freshShadowRoot(this)
    return super.createRenderRoot()
  }

  override connectedCallback(): void {
    super.connectedCallback()
    if (this.#host !== undefined || window.parent === window) return
    this.#host = new McpHost(window.parent, {
      context: context => {
        applyHostContext(context)
        const name = context.toolInfo?.tool?.name
        if (name !== undefined) this.#tool.name = name
      },
      input: args => {
        this.#tool.args = args
        const notation = typeof args['notation'] === 'string' ? args['notation'] : ''
        if (this._view.kind === 'waiting') this._view = { kind: 'waiting', notation }
      },
      result: result => {
        this.show(result)
      },
      cancelled: () => {
        if (this._view.kind === 'waiting') this._view = { kind: 'failed', message: 'Cancelled.' }
      }
    })
    void this.#host.connect()
  }

  /** Shows a tool result: the roll, or why there is none. */
  show(result: ToolResult): void {
    const rolled = result.isError === true ? null : toRollResult(result)
    if (isFields(result.structuredContent) && typeof result.structuredContent['game'] === 'string')
      this.#tool.name = 'roll_game'
    this._view =
      rolled === null
        ? { kind: 'failed', message: text(result) }
        : { kind: 'rolled', result: rolled }
  }

  async #again(): Promise<void> {
    const host = this.#host
    if (host === undefined || this._busy) return
    this._busy = true
    try {
      const result = await host.callTool(this.#tool.name, this.#tool.args)
      this.show(result)
      if (this._view.kind === 'rolled') {
        const { notation, total, description } = this._view.result
        await host.updateModelContext(
          `The user rolled again from the RANDSUM card: ${notation} came to ${shownWords(this._view.result) ?? total} (${description}). This roll replaces the one above.`
        )
      }
    } catch (error) {
      this._view = {
        kind: 'failed',
        message: error instanceof Error ? error.message : String(error)
      }
    } finally {
      this._busy = false
    }
  }

  protected override render(): TemplateResult {
    return html`<div class="rsui rsui-part">${this.#body()}</div>`
  }

  #body(): TemplateResult {
    const view = this._view
    if (view.kind === 'waiting') {
      return html`<div class="rsui-readout" role="group" data-empty="" aria-label="Result" aria-busy="true">
        <p class="rsui-readout-title">Rolling${view.notation === '' ? '' : ` ${view.notation}`}…</p>
      </div>`
    }
    if (view.kind === 'failed') {
      return html`<div class="rsui-readout" role="group" data-empty="" aria-label="Result">
        <p class="rsui-readout-title">No roll</p>
        <p class="rsui-readout-hint">${view.message}</p>
      </div>`
    }
    const check: NotationCheck = { kind: 'valid', description: view.result.description }
    const actions =
      this.#host === undefined
        ? nothing
        : html`<span class="rsui-card-actions">
            <button
              type="button"
              class="rsui-quiet-button"
              ?disabled=${this._busy}
              @click=${() => void this.#again()}
            >
              Roll again
            </button>
          </span>`
    return readout({ result: view.result, check, notation: view.result.notation }, actions)
  }
}

define('randsum-mcp-app', RandsumMcpApp)

declare global {
  interface HTMLElementTagNameMap {
    'randsum-mcp-app': RandsumMcpApp
  }
}
