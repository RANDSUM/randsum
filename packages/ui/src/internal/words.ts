// Dice with words on their faces (2d{fire,ice}) have no total, and their steps
// are face positions: a readout says what they show in place of both.
import { wordFaces } from '@randsum/roller/results'
import type { RollResult } from '../check'

/** What a roll of word dice shows, `ice, fire`, or `undefined` for a roll with a total. */
export function shownWords({ records }: Pick<RollResult, 'records'>): string | undefined {
  // roll() refuses to mix word dice with other pools, so they are the only one.
  const [record] = records
  return record === undefined ? undefined : wordFaces(record)?.join(', ')
}
