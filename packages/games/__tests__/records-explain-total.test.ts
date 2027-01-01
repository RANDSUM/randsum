// Every game's result explains and reproduces itself: its records add up to its
// total (with any modifier that the expression holds outside them), its
// expressions' values do too, and replaying its draws repeats it.
import { describe, expect, test } from 'bun:test'
import { createReplayRandom, createSeededRandom } from '@randsum/roller/random'
import { roll as blades } from '@randsum/games/blades'
import { roll as daggerheart } from '@randsum/games/daggerheart'
import { roll as fate } from '@randsum/games/fate'
import { roll as fifth } from '@randsum/games/fifth'
import { roll as pbta } from '@randsum/games/pbta'
import { roll as rootRpg } from '@randsum/games/root-rpg'
import { roll as salvageunion } from '@randsum/games/salvageunion'
import type { GameRollOptions } from '@randsum/games'
import type { RollExpression, RollRecord } from '@randsum/roller'
import { SU_TABLES } from './suTables'

interface Rolled {
  readonly total: number
  readonly result: unknown
  readonly rolls: readonly RollRecord[]
  readonly expressions: readonly RollExpression[]
  readonly draws: readonly number[]
}

/** A case: its name, the roll, and what its expression adds outside every record. */
const CASES: readonly (readonly [string, (options: GameRollOptions) => Rolled, number?])[] = [
  ['blades 0', o => blades(0, o)],
  ['blades 3', o => blades(3, o)],
  ['daggerheart', o => daggerheart({ modifier: 2 }, o), 2],
  ['daggerheart advantage', o => daggerheart({ modifier: -1, rollingWith: 'Advantage' }, o), -1],
  [
    'daggerheart disadvantage',
    o => daggerheart({ modifier: 3, rollingWith: 'Disadvantage' }, o),
    3
  ],
  ['fate', o => fate({ modifier: 2 }, o)],
  ['fate negative', o => fate({ modifier: -2 }, o)],
  ['fifth', o => fifth({ modifier: 5 }, o)],
  ['fifth advantage', o => fifth({ modifier: -1, rollingWith: 'Advantage' }, o)],
  ['fifth disadvantage', o => fifth({ modifier: 2, rollingWith: 'Disadvantage' }, o)],
  ['pbta', o => pbta({ stat: 1, forward: 1, ongoing: -1 }, o)],
  ['pbta advantage', o => pbta({ stat: 2, rollingWith: 'Advantage' }, o)],
  ['root-rpg', o => rootRpg({ bonus: 1 }, o)],
  ['salvageunion', o => salvageunion({ tableName: 'Core Mechanic', tables: SU_TABLES }, o)]
]

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0)

describe('a game roll explains its total', () => {
  for (const [name, play, outside = 0] of CASES) {
    test(`${name}: records and expressions add up to the total, and the draws repeat it`, () => {
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const rolled = play({ randomFn: createSeededRandom(seed) })
        expect(sum(rolled.rolls.map(r => r.appliedTotal ?? Number.NaN)) + outside).toBe(
          rolled.total
        )
        expect(
          sum(rolled.expressions.map(e => (typeof e.value === 'number' ? e.value : Number.NaN)))
        ).toBe(rolled.total)
        expect(rolled.draws.length).toBeGreaterThan(0)
        const replayed = play({ randomFn: createReplayRandom(rolled.draws) })
        expect(replayed.total).toBe(rolled.total)
        expect(replayed.result).toEqual(rolled.result)
        expect(replayed.rolls).toEqual(rolled.rolls)
      }
    })
  }

  test('Daggerheart keeps each die in its own record, and the modifier in the expression', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
      const rolled = daggerheart(
        { modifier: 3, rollingWith: 'Disadvantage' },
        { randomFn: createSeededRandom(seed) }
      )
      const record = (label: string): RollRecord | undefined =>
        rolled.rolls.find(r => r.label === label)
      expect(record('Hope')?.total).toBe(rolled.details.hope.roll)
      expect(record('Fear')?.total).toBe(rolled.details.fear.roll)
      expect(record('Disadvantage')?.parameters.arithmetic).toBe('subtract')
      expect(rolled.rolls.every(r => r.parameters.modifiers.plus === undefined)).toBe(true)
      expect(rolled.expressions.map(e => e.notation)).toEqual([
        '(1d12[Hope]+1d12[Fear]-1d6[Disadvantage])+3'
      ])
    }
  })

  test('fifth({ crit: false }) reports no criticals', () => {
    expect(fifth({ modifier: 0, crit: false }).details.criticals).toBeUndefined()
    expect(fifth({ modifier: 0, crit: true }).details.criticals).toBeDefined()
  })
})
