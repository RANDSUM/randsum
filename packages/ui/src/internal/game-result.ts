// A game roll as the readout's RollResult: the notation of its pools (or the
// game's name), and the game's name, headline and effects as the description.
// Shared by <randsum-game-card> and the MCP card.
import type { RollResult } from '../check'
import { describeGameRoll } from '../game-roll'
import type { GameRollLike } from '../game-roll'
import { poolName } from './steps'

export function gameRollResult(game: string, roll: GameRollLike): RollResult {
  const view = describeGameRoll(game, roll)
  const said = [view.said, ...view.effects.map(effect => effect.text)]
    .filter(part => part !== undefined)
    .join(' · ')
  return {
    total: view.total,
    records: view.records,
    notation: view.records.map(record => poolName(record).text).join(' + ') || view.title,
    description: said === '' ? view.title : `${view.title}: ${said}`
  }
}
