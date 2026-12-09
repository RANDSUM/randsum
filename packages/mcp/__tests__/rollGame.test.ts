import { describe, expect, test } from 'bun:test'
import { AVAILABLE_GAMES } from '@randsum/games'
import { TABLES_URL } from '@randsum/games/salvageunion'
import { clearGameTables } from '../src/tools/gameTables'
import { rollGame } from '../src/tools/rollGame'

describe('rollGame', () => {
  test('reports the dice as first rolled beside the ones that count', async () => {
    const result = await rollGame('blades', { rating: 3 })
    expect(result.initialRolls).toHaveLength(3)
    expect(result.rolls).toHaveLength(1)
  })

  test('exposes the full game list', async () => {
    expect(AVAILABLE_GAMES).toContain('blades')
    expect(AVAILABLE_GAMES).toContain('daggerheart')
    expect(AVAILABLE_GAMES).toContain('salvageunion')
    expect(AVAILABLE_GAMES).toHaveLength(7)
  })

  test('rolls fate with a modifier', async () => {
    const result = await rollGame('fate', { modifier: 1 })
    expect(result.game).toBe('fate')
    expect(typeof result.result).toBe('string')
    expect(Array.isArray(result.rolls)).toBe(true)
    expect(result.rolls.length).toBeGreaterThan(0)
  })

  test('rolls blades with a rating', async () => {
    const result = await rollGame('blades', { rating: 2 })
    expect(result.game).toBe('blades')
    expect(typeof result.result).toBe('string')
  })

  test('rolls daggerheart and surfaces details', async () => {
    const result = await rollGame('daggerheart', { modifier: 2 })
    expect(result.game).toBe('daggerheart')
    expect(result.details).toBeDefined()
  })

  test("surfaces daggerheart's announcement against a difficulty", async () => {
    const result = await rollGame('daggerheart', { modifier: 2, difficulty: 12 })
    expect(result.announcement?.headline).toBeString()
    expect(result.announcement?.margin).toBe(result.total - 12)
    expect(typeof result.announcement?.success).toBe('boolean')
  })

  test('games without an announcement leave it out', async () => {
    expect((await rollGame('fifth', { modifier: 1 })).announcement).toBeUndefined()
  })

  test('rolls fifth with advantage', async () => {
    const result = await rollGame('fifth', { modifier: 3, rollingWith: 'Advantage' })
    expect(result.game).toBe('fifth')
    expect(result.total).toBeGreaterThanOrEqual(1)
  })

  test('rolls salvageunion on a table read from salvageunion.io', async () => {
    clearGameTables()
    const asked: string[] = []
    const fetchTables = (url: string): Promise<Response> => {
      asked.push(url)
      return Promise.resolve(
        Response.json([{ name: 'Core Mechanic', table: { '1-20': { label: 'Any' } } }])
      )
    }
    const result = await rollGame('salvageunion', { tableName: 'Core Mechanic' }, { fetchTables })
    expect(asked).toEqual([TABLES_URL])
    expect(result.result).toMatchObject({ tableName: 'Core Mechanic', label: 'Any' })
    expect(result.game).toBe('salvageunion')
    expect(result.total).toBeGreaterThanOrEqual(1)
    expect(result.total).toBeLessThanOrEqual(20)
  })

  test('requires stat for pbta', async () => {
    await expect(rollGame('pbta', {})).rejects.toThrow(/requires params\.stat/)
  })

  test('rolls pbta when stat is provided', async () => {
    const result = await rollGame('pbta', { stat: 2, forward: 1 })
    expect(result.game).toBe('pbta')
    expect(typeof result.result).toBe('string')
  })

  test('requires bonus for root-rpg', async () => {
    await expect(rollGame('root-rpg', {})).rejects.toThrow(/requires params\.bonus/)
  })

  test('rolls root-rpg when bonus is provided', async () => {
    const result = await rollGame('root-rpg', { bonus: 1 })
    expect(result.game).toBe('root-rpg')
    expect(typeof result.result).toBe('string')
  })
})
