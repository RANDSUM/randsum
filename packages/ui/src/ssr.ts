// Server rendering: turns markup that uses the elements into HTML with each
// element's shadow root already filled in (Declarative Shadow DOM), so the
// roller shows from the first frame, before any script runs. In the browser,
// import the elements as usual; each replaces its server-rendered copy with
// the live one on upgrade.
//
//   import { renderToString } from '@randsum/ui/ssr'
//   const html = await renderToString('<randsum-roller size="mini" notation="4d6L"></randsum-roller>')
//
// @randsum/ui extends @srdtown/ui, so the markup may mix both kits' tags:
// `<st-footer>` with a `<randsum-rolls-by slot="stamps">` renders in one call.
//
// Runs in Node, Bun, Deno and edge runtimes. Needs @lit-labs/ssr installed.
import { render } from '@lit-labs/ssr'
import { collectResult } from '@lit-labs/ssr/lib/render-result.js'
import { unsafeStatic, html as staticHtml } from 'lit/static-html.js'
// Defines every st-* element for the server (after @lit-labs/ssr's DOM shim).
import '@srdtown/ui/ssr'
import './roller'
import './scope'
import './notation-field'
import './roll-button'
import './status-line'
import './key-pad'
import './preset-list'
import './game-card'
import './readout'
import './roll-steps'
import './table-roller'
import './rolls-by'

/**
 * Renders HTML that contains `<randsum-*>` (and `<st-*>`) tags. Attributes carry the
 * properties (`presets` and `keys` as JSON). Resolves to the HTML string.
 */
export async function renderToString(markup: string): Promise<string> {
  return collectResult(render(staticHtml`${unsafeStatic(markup)}`))
}

/** An attribute value: a string or number as is, `true` as a bare attribute, an object or array as JSON. `false`, `undefined` and `null` leave it out. */
export type AttributeValue = string | number | boolean | object | undefined | null

const escapeAttribute = (value: string): string =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

const kebab = (name: string): string => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)

/**
 * One `<randsum-*>` tag as markup, its properties written as attributes
 * (`presetsLabel` → `presets-label`). What the Astro components render with;
 * `inner` is HTML to put inside it, such as a scope's parts.
 */
export function elementMarkup(
  tag: string,
  properties: Readonly<Record<string, AttributeValue>>,
  inner = ''
): string {
  const attributes = Object.entries(properties).flatMap(([name, value]) => {
    if (value === undefined || value === null || value === false) return []
    if (value === true) return [kebab(name)]
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value)
    return [`${kebab(name)}="${escapeAttribute(text)}"`]
  })
  return `<${tag}${attributes.map(attribute => ` ${attribute}`).join('')}>${inner}</${tag}>`
}

/** `elementMarkup`, rendered with its shadow root filled in. */
export async function renderElement(
  tag: string,
  properties: Readonly<Record<string, AttributeValue>>,
  inner = ''
): Promise<string> {
  return renderToString(elementMarkup(tag, properties, inner))
}
