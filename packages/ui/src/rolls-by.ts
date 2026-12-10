// <randsum-rolls-by>: the "Rolls by RANDSUM" stamp a site puts in its footer
// when its dice roll through RANDSUM. The wordmark is "Rolls by" and the
// RANDSUM mark (the d6 whose pips spell R); `mark-only` drops the words and
// leaves the mark on its own. One colour, currentColor, so it takes the
// host's ink; it links to randsum.dev. The words are Gabarito 700 drawn as
// outlines, so the stamp needs no font. apps/site/public/brand/rolls-by-randsum*.svg
// are the same art as standalone files.
import { css, html, LitElement, svg } from 'lit'
import type { CSSResultGroup, PropertyDeclarations, SVGTemplateResult, TemplateResult } from 'lit'
import { define, freshShadowRoot } from './internal/element'

/** The mark's finish: `outline` at rest, `knockout` (pips cut from a solid die) at small sizes. */
export type RollsByVariant = 'outline' | 'knockout'

/** Where the stamp links unless `href` says otherwise. */
export const ROLLS_BY_HREF = 'https://randsum.dev'

/** The stamp's accessible name, and its text where only text fits. */
export const ROLLS_BY_LABEL = 'Rolls by RANDSUM'

/** "Rolls by", Gabarito 700 at a 46-unit cap height on a 100-unit-tall stamp. */
const WORDS =
  'M4.05 73V27H21.01Q25.94 27 29.82 28.96Q33.71 30.92 35.97 34.5Q38.23 38.08 38.23 43.01Q38.23 48.01 35.97 51.59Q33.71 55.17 29.82 57.09Q25.94 59.02 21.01 59.02H11.75V49.49H20.26Q23.98 49.49 26.04 47.84Q28.1 46.18 28.1 43.01Q28.1 39.83 26.04 38.18Q23.98 36.52 20.26 36.52H11.69L13.91 34.3V73ZM27.9 73 18.1 54.29H28.91L38.7 73ZM58.77 73.81Q53.63 73.81 49.72 71.62Q45.8 69.42 43.64 65.5Q41.47 61.58 41.47 56.52Q41.47 51.38 43.64 47.47Q45.8 43.55 49.72 41.35Q53.63 39.16 58.77 39.16Q63.97 39.16 67.89 41.35Q71.8 43.55 74 47.47Q76.19 51.38 76.19 56.52Q76.19 61.58 74 65.5Q71.8 69.42 67.89 71.62Q63.97 73.81 58.77 73.81ZM58.77 64.22Q62.08 64.22 64.14 62.09Q66.2 59.96 66.2 56.52Q66.2 53.01 64.14 50.84Q62.08 48.68 58.77 48.68Q55.59 48.68 53.53 50.81Q51.47 52.94 51.47 56.45Q51.47 59.96 53.53 62.09Q55.59 64.22 58.77 64.22ZM89.91 73.34Q87.41 73.34 85.31 72.32Q83.22 71.31 81.94 69.18Q80.65 67.06 80.65 63.48V27H90.45V59.96Q90.45 62.46 91.36 63.17Q92.27 63.88 93.69 63.88V73Q93.01 73.14 91.9 73.24Q90.78 73.34 89.91 73.34ZM107.47 73.34Q104.97 73.34 102.88 72.32Q100.78 71.31 99.5 69.18Q98.21 67.06 98.21 63.48V27H108.01V59.96Q108.01 62.46 108.92 63.17Q109.83 63.88 111.25 63.88V73Q110.58 73.14 109.46 73.24Q108.35 73.34 107.47 73.34ZM127.87 74.01Q123.88 74.01 120.4 72.46Q116.93 70.91 114.09 67.12L119.69 61.72Q121.99 64.08 124.09 65.1Q126.18 66.11 128.68 66.11Q130.16 66.11 131.08 65.47Q131.99 64.83 131.99 63.88Q131.99 63.07 131.45 62.53Q130.91 61.99 129.42 61.45Q127.94 60.91 125.1 60.17Q119.9 58.88 117.36 56.42Q114.83 53.95 114.83 49.83Q114.83 46.86 116.38 44.39Q117.94 41.93 120.84 40.44Q123.75 38.96 127.73 38.96Q132.46 38.96 135.77 40.75Q139.08 42.54 141.24 45.1L135.16 50.3Q133.68 48.95 131.58 48.01Q129.49 47.06 126.85 47.06Q125.44 47.06 124.42 47.6Q123.41 48.14 123.41 49.22Q123.41 50.24 124.63 50.91Q125.84 51.59 129.49 52.47Q135.64 53.95 138.3 56.45Q140.97 58.95 140.97 63.14Q140.97 66.38 139.28 68.85Q137.59 71.31 134.62 72.66Q131.65 74.01 127.87 74.01ZM180.76 73.81Q176.43 73.81 173.19 71.68Q169.95 69.56 168.16 65.67Q166.37 61.79 166.37 56.45Q166.37 50.84 168.13 46.99Q169.88 43.14 173.09 41.15Q176.3 39.16 180.69 39.16Q185.15 39.16 188.59 41.35Q192.04 43.55 194 47.47Q195.96 51.38 195.96 56.45Q195.96 61.52 194.03 65.47Q192.11 69.42 188.69 71.62Q185.28 73.81 180.76 73.81ZM162.45 73V27H172.31V49.16H171.71V64.56H172.31L169.81 73ZM178.87 64.56Q181.91 64.56 183.9 62.29Q185.89 60.03 185.89 56.45Q185.89 52.94 183.9 50.68Q181.91 48.41 178.87 48.41Q175.89 48.41 173.87 50.68Q171.84 52.94 171.84 56.45Q171.84 60.03 173.87 62.29Q175.89 64.56 178.87 64.56ZM210.68 70.5 197.44 39.97H207.44L220 69.01ZM203.59 85.83 223.52 39.97H233.51L213.65 85.83Z'

/** Where the mark starts after the words, and the full stamp's width. */
const MARK_X = 257.92
const STAMP_WIDTH = 357.92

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
  // Size comes from the host's font size: the stamp is 1.5em tall unless the
  // page sets a height on the element.
  static override styles: CSSResultGroup = css`
    :host {
      display: inline-block;
      block-size: 1.5em;
      color: inherit;
      line-height: 0;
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
    variant: { type: String, reflect: true },
    markOnly: { type: Boolean, attribute: 'mark-only', reflect: true }
  }

  /** Where the stamp links. Defaults to https://randsum.dev. */
  declare href: string
  /** The mark's finish. Defaults to `outline`. */
  declare variant: RollsByVariant
  /** Shows only the mark, without "Rolls by". */
  declare markOnly: boolean

  constructor() {
    super()
    this.href = ROLLS_BY_HREF
    this.variant = 'outline'
    this.markOnly = false
  }

  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    freshShadowRoot(this)
    return super.createRenderRoot()
  }

  protected override render(): TemplateResult {
    const variant: RollsByVariant = this.variant === 'knockout' ? 'knockout' : 'outline'
    const width = this.markOnly ? 100 : STAMP_WIDTH
    const x = this.markOnly ? 0 : MARK_X
    return html`<a part="link" href=${this.href} aria-label=${ROLLS_BY_LABEL}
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
