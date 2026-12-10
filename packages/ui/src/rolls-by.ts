// <randsum-rolls-by>: the "Rolls by RANDSUM" stamp a site puts in its footer
// when its dice roll through RANDSUM. The wordmark is "Rolls by" and the
// RANDSUM mark (the d6 whose pips spell R); `mark-only` drops the words and
// leaves the mark on its own. One colour, currentColor, so it takes the
// host's ink; it links to randsum.dev. The words are Gabarito 700 drawn as
// outlines, so the stamp needs no font. apps/site/public/brand/rolls-by-randsum*.svg
// are the same art as standalone files.
import { css, html, LitElement, nothing, svg } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, SVGTemplateResult, TemplateResult } from 'lit'
import { define, freshShadowRoot } from './internal/define'

/** The mark's finish: `outline` at rest, `knockout` (pips cut from a solid die) at small sizes. */
export type RollsByVariant = 'outline' | 'knockout'

/** Where the stamp links unless `href` says otherwise. */
export const ROLLS_BY_HREF = 'https://randsum.dev'

/** The stamp's accessible name, and its text where only text fits. */
export const ROLLS_BY_LABEL = 'Rolls by RANDSUM'

/** "Rolls by", Gabarito 700 at a 34-unit cap height on a 100-unit-tall stamp. */
const WORDS =
  'M3 67V33H15.53Q19.17 33 22.04 34.45Q24.91 35.9 26.59 38.54Q28.26 41.19 28.26 44.83Q28.26 48.53 26.59 51.17Q24.91 53.82 22.04 55.24Q19.17 56.67 15.53 56.67H8.69V49.63H14.98Q17.72 49.63 19.25 48.4Q20.77 47.18 20.77 44.83Q20.77 42.49 19.25 41.26Q17.72 40.04 14.98 40.04H8.64L10.28 38.39V67ZM20.62 67 13.38 53.17H21.37L28.61 67ZM43.44 67.6Q39.64 67.6 36.75 65.98Q33.85 64.35 32.25 61.46Q30.65 58.56 30.65 54.82Q30.65 51.02 32.25 48.13Q33.85 45.23 36.75 43.61Q39.64 41.99 43.44 41.99Q47.28 41.99 50.18 43.61Q53.07 45.23 54.69 48.13Q56.32 51.02 56.32 54.82Q56.32 58.56 54.69 61.46Q53.07 64.35 50.18 65.98Q47.28 67.6 43.44 67.6ZM43.44 60.51Q45.88 60.51 47.41 58.94Q48.93 57.36 48.93 54.82Q48.93 52.22 47.41 50.62Q45.88 49.03 43.44 49.03Q41.09 49.03 39.57 50.6Q38.04 52.17 38.04 54.77Q38.04 57.36 39.57 58.94Q41.09 60.51 43.44 60.51ZM66.45 67.25Q64.6 67.25 63.06 66.5Q61.51 65.75 60.56 64.18Q59.61 62.61 59.61 59.96V33H66.85V57.36Q66.85 59.21 67.53 59.74Q68.2 60.26 69.25 60.26V67Q68.75 67.1 67.93 67.17Q67.1 67.25 66.45 67.25ZM79.43 67.25Q77.59 67.25 76.04 66.5Q74.49 65.75 73.54 64.18Q72.59 62.61 72.59 59.96V33H79.83V57.36Q79.83 59.21 80.51 59.74Q81.18 60.26 82.23 60.26V67Q81.73 67.1 80.91 67.17Q80.08 67.25 79.43 67.25ZM94.51 67.75Q91.57 67.75 88.99 66.6Q86.42 65.45 84.33 62.66L88.47 58.66Q90.17 60.41 91.72 61.16Q93.26 61.91 95.11 61.91Q96.21 61.91 96.88 61.43Q97.56 60.96 97.56 60.26Q97.56 59.66 97.16 59.26Q96.76 58.86 95.66 58.46Q94.56 58.06 92.46 57.51Q88.62 56.57 86.75 54.74Q84.88 52.92 84.88 49.88Q84.88 47.68 86.02 45.86Q87.17 44.03 89.32 42.94Q91.47 41.84 94.41 41.84Q97.91 41.84 100.35 43.16Q102.8 44.48 104.4 46.38L99.9 50.22Q98.8 49.23 97.26 48.53Q95.71 47.83 93.76 47.83Q92.71 47.83 91.96 48.23Q91.22 48.63 91.22 49.43Q91.22 50.17 92.11 50.67Q93.01 51.17 95.71 51.82Q100.25 52.92 102.22 54.77Q104.2 56.62 104.2 59.71Q104.2 62.11 102.95 63.93Q101.7 65.75 99.5 66.75Q97.31 67.75 94.51 67.75ZM133.6 67.6Q130.41 67.6 128.01 66.03Q125.62 64.45 124.29 61.58Q122.97 58.71 122.97 54.77Q122.97 50.62 124.27 47.78Q125.57 44.93 127.94 43.46Q130.31 41.99 133.55 41.99Q136.85 41.99 139.4 43.61Q141.94 45.23 143.39 48.13Q144.84 51.02 144.84 54.77Q144.84 58.51 143.41 61.43Q141.99 64.35 139.47 65.98Q136.95 67.6 133.6 67.6ZM120.07 67V33H127.36V49.38H126.91V60.76H127.36L125.52 67ZM132.21 60.76Q134.45 60.76 135.93 59.09Q137.4 57.41 137.4 54.77Q137.4 52.17 135.93 50.5Q134.45 48.83 132.21 48.83Q130.01 48.83 128.51 50.5Q127.01 52.17 127.01 54.77Q127.01 57.41 128.51 59.09Q130.01 60.76 132.21 60.76ZM155.72 65.15 145.94 42.59H153.32L162.61 64.05ZM150.48 76.49 165.21 42.59H172.6L157.92 76.49Z'

/** Where the mark starts after the words, and the full stamp's width. */
const MARK_X = 190.9
const STAMP_WIDTH = 290.9

/** The roller's pips: R on a d6 face (100-unit box, pip radius 8). */
const PIPS: readonly (readonly [number, number])[] = [
  [28, 28],
  [50, 28],
  [28, 50],
  [50, 50],
  [28, 72],
  [72, 72]
]

const BODY =
  'M26 0H74A26 26 0 0 1 100 26V74A26 26 0 0 1 74 100H26A26 26 0 0 1 0 74V26A26 26 0 0 1 26 0Z'

/** The mark's path data for `variant`, on a 100-unit box at the origin. */
export function rollsByMark(variant: RollsByVariant): SVGTemplateResult {
  if (variant === 'knockout') {
    const holes = PIPS.map(([cx, cy]) => `M${cx - 8} ${cy}a8 8 0 1 0 16 0a8 8 0 1 0-16 0Z`).join('')
    return svg`<path d=${BODY + holes} fill-rule="evenodd"></path>`
  }
  return svg`<rect x="4" y="4" width="92" height="92" rx="22" fill="none" stroke="currentColor" stroke-width="8"></rect>${PIPS.map(
    ([cx, cy]) => svg`<circle cx=${cx} cy=${cy} r="8"></circle>`
  )}`
}

export class RandsumRollsBy extends LitElement {
  // The stamp is one line of the surrounding text tall (1lh, 1.5em where lh
  // is unknown), so it sits in a footer's line without adding height, unless
  // the page sets a height on the element. Flex, not inline-block, so no line
  // box of its own pads it out.
  static override styles: CSSResultGroup = css`
    :host {
      display: inline-flex;
      block-size: 1.5em;
      block-size: 1lh;
      vertical-align: top;
      color: inherit;
    }
    :host([hidden]) {
      display: none;
    }
    a {
      display: inline-block;
      block-size: 100%;
      color: inherit;
    }
    a:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }
    svg {
      display: block;
      block-size: 100%;
      inline-size: auto;
    }
  `

  static override properties: PropertyDeclarations = {
    href: { type: String },
    target: { type: String },
    variant: { type: String, reflect: true },
    markOnly: { type: Boolean, attribute: 'mark-only', reflect: true }
  }

  /** Where the stamp links. Defaults to https://randsum.dev. */
  declare href: string
  /** The link's target, such as `_blank` for a new tab (which also sets `rel="noopener"`). Unset by default. */
  declare target: string | undefined
  /** The mark's finish. Defaults to `outline`. */
  declare variant: RollsByVariant
  /** Shows only the mark, without "Rolls by". */
  declare markOnly: boolean

  constructor() {
    super()
    this.href = ROLLS_BY_HREF
    this.target = undefined
    this.variant = 'outline'
    this.markOnly = false
  }

  /** Whether the server-rendered link had focus when the element upgraded. */
  #refocus = false

  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    // Swapping the server-rendered link for the live one would drop keyboard
    // focus, so note it here and give it back in firstUpdated.
    this.#refocus = (this.shadowRoot?.activeElement ?? null) !== null
    freshShadowRoot(this)
    return super.createRenderRoot()
  }

  protected override firstUpdated(): void {
    if (this.#refocus) this.shadowRoot?.querySelector('a')?.focus()
  }

  protected override render(): TemplateResult {
    const variant: RollsByVariant = this.variant === 'knockout' ? 'knockout' : 'outline'
    const width = this.markOnly ? 100 : STAMP_WIDTH
    const x = this.markOnly ? 0 : MARK_X
    const target = this.target || undefined
    return html`<a
      part="link"
      href=${this.href}
      target=${target ?? nothing}
      rel=${target === '_blank' ? 'noopener' : nothing}
      aria-label=${ROLLS_BY_LABEL}
      ><svg part="stamp" viewBox=${`0 0 ${width} 100`} fill="currentColor" aria-hidden="true" focusable="false">
        ${this.markOnly ? svg`` : svg`<path part="words" d=${WORDS}></path>`}
        <g part="mark" transform=${`translate(${x} 0)`}>${rollsByMark(variant)}</g>
      </svg></a
    >`
  }
}

define('randsum-rolls-by', RandsumRollsBy)

declare global {
  interface HTMLElementTagNameMap {
    'randsum-rolls-by': RandsumRollsBy
  }
}
