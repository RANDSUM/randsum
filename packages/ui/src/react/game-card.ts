// <GameCard>: <randsum-game-card> for React. Give it a @randsum/games result as `roll`.
import type React from 'react'
import { renderPart, useElement } from '../internal/react'
import type { GameRollLike, StepsLayout } from '../game-card'
import '../game-card'

export type { GameRollLike } from '../game-card'

export interface GameCardProps {
  /** The game's shortcode: `daggerheart`, `fifth`. */
  readonly game: string
  /** Any `@randsum/games` result. */
  readonly roll: GameRollLike
  /** `lanes` (the default) gives each die a column down the steps; `stacks` keeps one row of dice. */
  readonly layout?: StepsLayout
  readonly className?: string
}

export function GameCard({ className, ...properties }: GameCardProps): React.JSX.Element {
  const { ref } = useElement<HTMLElement>(properties)
  return renderPart('randsum-game-card', ref, className)
}
