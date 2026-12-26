// Every game's result explains and reproduces itself: its records add up to its
// total, its expressions' values do too, and replaying its draws repeats it.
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
import type { RollRecord } from '@randsum/roller'
import { SU_TABLES } from './suTables'

interface Rolled {
  readonly total: number
  readonly result: unknown
  readonly rolls: readonly RollRecord[]
  readonly expressions: readonly { readonly value: number | null }[]
  readonly draws: readonly number[]
}

const CASES: readonly (readonly [string, (options: GameRollOptions) => Rolled])[] = [
  ['blades 0', o => blades(0, o)],
  ['blades 3', o => blades(3, o)],
  ['daggerheart', o => daggerheart({ modifier: 2 }, o)],
  ['daggerheart advantage', o => daggerheart({ modifier: -1, rollingWith: 'Advantage' }, o)],
  ['daggerheart disadvantage', o => daggerheart({ modifier: 3, rollingWith: 'Disadvantage' }, o)],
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
  for (const [name, play] of CASES) {
    test(`${name}: records and expressions add up to the total, and the draws repeat it`, () => {
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
        const rolled = play({ randomFn: createSeededRandom(seed) })
        expect(sum(rolled.rolls.map(r => r.appliedTotal ?? Number.NaN))).toBe(rolled.total)
        expect(sum(rolled.expressions.map(e => e.value ?? Number.NaN))).toBe(rolled.total)
        expect(rolled.draws.length).toBeGreaterThan(0)
        const replayed = play({ randomFn: createReplayRandom(rolled.draws) })
        expect(replayed.total).toBe(rolled.total)
        expect(replayed.result).toEqual(rolled.result)
        expect(replayed.rolls).toEqual(rolled.rolls)
      }
    })
  }

  test('Daggerheart records the Disadvantage die as subtracted and the modifier', () => {
    const rolled = daggerheart(
      { modifier: 3, rollingWith: 'Disadvantage' },
      { randomFn: createSeededRandom(9) }
    )
    const disadvantage = rolled.rolls.find(r => r.label === 'Disadvantage')
    expect(disadvantage?.parameters.arithmetic).toBe('subtract')
    expect(rolled.rolls.some(r => r.parameters.modifiers.plus === 3)).toBe(true)
  })

  test('fifth({ crit: false }) reports no criticals', () => {
    expect(fifth({ modifier: 0, crit: false }).details.criticals).toBeUndefined()
    expect(fifth({ modifier: 0, crit: true }).details.criticals).toBeDefined()
  })
})
