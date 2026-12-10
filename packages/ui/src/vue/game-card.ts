// <GameCard>: <randsum-game-card> for Vue. Give it a @randsum/games result as `roll`.
import { defineComponent } from 'vue'
import type { DefineSetupFnComponent } from 'vue'
import { renderElement } from '../internal/vue'
import type { GameRollLike, StepsLayout } from '../game-card'
import '../game-card'

export type { GameRollLike } from '../game-card'

export interface GameCardProps {
  readonly game: string
  readonly roll: GameRollLike
  /** `lanes` (the default) gives each die a column down the steps; `stacks` keeps one row of dice. */
  readonly layout?: StepsLayout
}

export const GameCard: DefineSetupFnComponent<GameCardProps> = defineComponent(
  (props: GameCardProps) => () => renderElement('randsum-game-card', { ...props }),
  { name: 'RandsumGameCard', props: ['game', 'roll', 'layout'] }
)
