// <randsum-game-card>: a game roll as a card: the total, the game's name, what
// the rules make of it (`13 with Hope`) and what it changes (`+1 Hope`), above
// every step of the dice. Give it any @randsum/games result as `roll` and the
// game's shortcode as `game`. It never rolls on its own.
import { LitElement, html, nothing } from 'lit'
import type { CSSResultGroup, PropertyDeclarations } from 'lit'
import type { GameRollLike } from './game-roll'
import { define, freshShadowRoot } from './internal/element'
import { gameRollResult } from './internal/game-result'
import { readout } from './internal/parts/readout'
import type { StepsLayout } from './internal/parts/roll-steps'
import { sheet } from './internal/styles'

export type { GameRollLike } from './game-roll'
export type { StepsLayout }

export class RandsumGameCard extends LitElement {
  static override styles: CSSResultGroup = sheet
  static override properties: PropertyDeclarations = {
    game: { reflect: true },
    roll: { type: Object },
    layout: { reflect: true }
  }

  /** The game's shortcode, as `@randsum/games` names its subpath: `daggerheart`, `fifth`. */
  declare game: string | undefined

  /** The roll to show: any `@randsum/games` result. */
  declare roll: GameRollLike | undefined

  /** `lanes` (the default) gives each die a column down the steps; `stacks` keeps one row of dice. */
  declare layout: StepsLayout | undefined

  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    freshShadowRoot(this)
    return super.createRenderRoot()
  }

  protected override render(): unknown {
    if (this.game === undefined || this.roll === undefined) return nothing
    const result = gameRollResult(this.game, this.roll)
    return html`<div class="rsui rsui-part">
      ${readout(
        {
          result,
          check: { kind: 'valid', description: result.description },
          notation: result.notation
        },
        nothing,
        this.layout ?? 'lanes'
      )}
    </div>`
  }
}

define('randsum-game-card', RandsumGameCard)

declare global {
  interface HTMLElementTagNameMap {
    'randsum-game-card': RandsumGameCard
  }
}
