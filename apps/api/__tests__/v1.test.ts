import { describe, expect, spyOn, test } from 'bun:test'
import { AVAILABLE_GAMES } from '@randsum/games'
import { handleV1 } from '../src/v1'

const origin = 'https://api.randsum.dev'

function get(path: string, input: Record<string, unknown> = {}): ReturnType<typeof handleV1> {
  return handleV1({ method: 'GET', path, input, origin })
}

function post(path: string, input: Record<string, unknown>): ReturnType<typeof handleV1> {
  return handleV1({ method: 'POST', path, input, origin })
}

describe('/v1', () => {
  test('lists every endpoint, cacheably', async () => {
    const result = await get('/v1')
    expect(result.status).toBe(200)
    expect(result.cacheable).toBe(true)
    expect(result.body).toMatchObject({ version: 'v1', mcp: `${origin}/mcp` })
  })

  test('unknown routes and methods are 404s', async () => {
    expect((await get('/v1/nope')).status).toBe(404)
    expect((await post('/v1/games', {})).status).toBe(404)
    expect((await post('/v1/random', {})).status).toBe(404)
  })
})

describe('/v1/roll', () => {
  test('rolls notation from a query or a body', async () => {
    expect(await get('/v1/roll', { notation: '4d6L' })).toMatchObject({
      status: 200,
      body: { notation: '4d6L', pools: [{ notation: '4d6L' }] }
    })
    expect((await post('/v1/roll', { notation: '2d20H+5' })).status).toBe(200)
  })

  test('a seed makes the roll reproducible, from a numeral or a number', async () => {
    const a = await get('/v1/roll', { notation: '10d6', seed: '42' })
    const b = await post('/v1/roll', { notation: '10d6', seed: 42 })
    expect(a.status).toBe(200)
    expect(a.body).toEqual(b.body)
  })

  test('bad input is a 400 with a reason', async () => {
    expect((await get('/v1/roll')).status).toBe(400)
    expect((await get('/v1/roll', { notation: 'x'.repeat(1001) })).status).toBe(400)
    expect(await get('/v1/roll', { notation: '4d6', seed: '1.5' })).toMatchObject({
      status: 400,
      body: { error: '"seed" must be an integer.' }
    })
    const invalid = await get('/v1/roll', { notation: '4d' })
    expect(invalid.status).toBe(400)
    expect(invalid.body).toHaveProperty('error')
  })
})

describe('long form', () => {
  test('matches the short form: same notation, same seeded dice', async () => {
    const short = await get('/v1/roll', { notation: '4d6L+3', seed: '9' })
    const dotted = await get('/v1/roll', {
      sides: '6',
      quantity: '4',
      'modifiers.drop.lowest': '1',
      'modifiers.plus': '3',
      seed: '9'
    })
    const bracketed = await get('/v1/roll', {
      sides: '6',
      quantity: '4',
      'modifiers[drop][lowest]': '1',
      'modifiers[plus]': '3',
      seed: '9'
    })
    const nested = await post('/v1/roll', {
      sides: 6,
      quantity: 4,
      modifiers: { drop: { lowest: 1 }, plus: 3 },
      seed: 9
    })
    expect(short.status).toBe(200)
    expect(dotted.body).toEqual(short.body)
    expect(bracketed.body).toEqual(short.body)
    expect(nested.body).toEqual(short.body)
  })

  test('reads JSON values out of query strings', async () => {
    expect(
      await get('/v1/roll', { sides: '6', quantity: '3', 'modifiers.reroll.exact': '[1,2]' })
    ).toMatchObject({ status: 200, body: { notation: '3d6R{1,2}' } })
  })

  test('a list of sides rolls those faces', async () => {
    const numbers = await get('/v1/roll', { sides: '[2,3,5]', quantity: '20' })
    expect(numbers).toMatchObject({ status: 200, body: { notation: '20d{2,3,5}' } })
    expect(numbers.body).not.toHaveProperty('pools.0.faces')

    expect(await post('/v1/roll', { sides: ['fire', 'fire'], quantity: 2 })).toMatchObject({
      status: 200,
      body: { notation: '2d{fire,fire}', pools: [{ faces: ['fire', 'fire'] }] }
    })
    expect(await post('/v1/roll', { sides: ['a,b', 'c'] })).toMatchObject({ status: 400 })
  })

  test('validate answers in both forms', async () => {
    expect((await get('/v1/validate', { notation: '4d6L' })).body).toMatchObject({
      valid: true,
      options: [{ sides: 6, quantity: 4, modifiers: { drop: { lowest: 1 } } }]
    })
    expect(
      (await get('/v1/validate', { sides: '6', quantity: '4', 'modifiers.drop.lowest': '1' })).body
    ).toMatchObject({ notation: '4d6L', valid: true })
  })

  test('refuses unknown modifiers, missing sides, and mixing forms', async () => {
    expect(await get('/v1/roll', { sides: '6', 'modifiers.bogus': '1' })).toMatchObject({
      status: 400,
      body: { error: 'Unknown or unusable modifier "bogus".' }
    })
    expect(
      (await get('/v1/validate', { sides: '6', 'modifiers.plus': '3', 'modifiers.multiply': '2' }))
        .body
    ).toMatchObject({ notation: '(1d6+3)*2', valid: true })
    expect(
      (await get('/v1/roll', { sides: '6', 'modifiers.plus': '3', 'modifiers.bogus': '2' })).status
    ).toBe(400)
    expect((await get('/v1/roll', { quantity: '4' })).status).toBe(400)
    expect((await get('/v1/roll', { sides: 'banana' })).status).toBe(400)
    expect((await get('/v1/roll', { notation: '1d6', sides: '6' })).status).toBe(400)
  })
})

describe('/v1/validate', () => {
  test('describes valid notation and explains invalid notation', async () => {
    expect((await get('/v1/validate', { notation: '4d6L' })).body).toMatchObject({ valid: true })
    const invalid = await get('/v1/validate', { notation: '4d' })
    expect(invalid.status).toBe(200)
    expect(invalid.body).toMatchObject({ valid: false })
    expect(invalid.body).toHaveProperty('error')
  })
})

describe('/v1/random', () => {
  test('defaults to one integer from 1 to 100', async () => {
    const result = await get('/v1/random')
    expect(result.status).toBe(200)
    expect(result.cacheable).toBeUndefined()
    const body = result.body as { readonly values: readonly number[] }
    expect(body.values).toHaveLength(1)
    expect(body.values[0]).toBeGreaterThanOrEqual(1)
    expect(body.values[0]).toBeLessThanOrEqual(100)
  })

  test('honours min, max and count', async () => {
    const fill = (words: Uint32Array): void => {
      words.fill(7)
    }
    const result = await handleV1(
      { method: 'GET', path: '/v1/random', input: { min: '10', max: '19', count: '3' }, origin },
      fill
    )
    expect(result.body).toEqual({ min: 10, max: 19, count: 3, values: [17, 17, 17] })
  })

  test('bad bounds are 400s', async () => {
    expect((await get('/v1/random', { min: 'a' })).status).toBe(400)
    expect((await get('/v1/random', { min: '5', max: '1' })).status).toBe(400)
    expect((await get('/v1/random', { count: '5000' })).status).toBe(400)
  })
})

describe('/v1/games', () => {
  test('lists every game with its inputs', async () => {
    const body = (await get('/v1/games')).body as {
      readonly games: readonly { readonly game: string }[]
    }
    expect(body.games.map(g => g.game)).toEqual([...AVAILABLE_GAMES])
  })

  test('rolls a game from query strings, typed by the spec', async () => {
    expect(await get('/v1/games/blades/roll', { rating: '3' })).toMatchObject({
      status: 200,
      body: { game: 'blades' }
    })
    expect(await get('/v1/games/fifth/roll', { modifier: '5', crit: 'true' })).toMatchObject({
      status: 200,
      body: { game: 'fifth' }
    })
  })

  test('rolls a game from a JSON body', async () => {
    expect(await post('/v1/games/fate/roll', { modifier: 2 })).toMatchObject({
      status: 200,
      body: { game: 'fate' }
    })
  })

  test('names the field that is wrong', async () => {
    expect((await get('/v1/games/fate/roll', { modifier: '99' })).body).toMatchObject({
      error: '"modifier" must be at most 5.'
    })
    expect((await get('/v1/games/fate/roll', { modifier: 'lots' })).body).toMatchObject({
      error: '"modifier" must be an integer.'
    })
    expect((await get('/v1/games/fifth/roll', { crit: 'maybe' })).body).toMatchObject({
      error: '"crit" must be a boolean.'
    })
    expect((await get('/v1/games/fifth/roll', { rollingWith: 'Sideways' })).body).toMatchObject({
      error: '"rollingWith" must be one of "Advantage", "Disadvantage".'
    })
  })

  test('a required input that is missing is a 400', async () => {
    expect(await get('/v1/games/pbta/roll')).toMatchObject({
      status: 400,
      body: { error: '"pbta" requires "stat".' }
    })
  })

  test('an unknown game is a 404 that lists the real ones', async () => {
    expect(await get('/v1/games/chess/roll')).toMatchObject({
      status: 404,
      body: { games: [...AVAILABLE_GAMES] }
    })
  })
})

describe('errors by whose they are', () => {
  test('too many dice is a 400, rolled or validated', async () => {
    expect(await get('/v1/roll', { notation: '10000d6x1000' })).toMatchObject({ status: 400 })
    expect(await get('/v1/roll', { notation: '100d6!{>0}' })).toMatchObject({
      status: 400,
      body: { code: 'ROLL_ERROR' }
    })
    expect(await get('/v1/validate', { notation: '10000d6x1000' })).toMatchObject({
      status: 200,
      body: { valid: false }
    })
  })

  test("an unknown Salvage Union table is a 400, and its owner's outage a 502", async () => {
    const answer = spyOn(globalThis, 'fetch')
    const logged = spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      answer.mockResolvedValueOnce(new Response('down', { status: 503 }))
      const outage = await get('/v1/games/salvageunion/roll', { tableName: 'Morale' })
      expect(outage).toMatchObject({ status: 502, body: { code: 'EXTERNAL_REF_FAILED' } })
      expect(logged).toHaveBeenCalledTimes(1)
      // A log line has to say what went wrong, not only where.
      expect(logged.mock.calls[0]?.[0]).toMatchObject({
        code: 'EXTERNAL_REF_FAILED',
        message: expect.stringContaining('salvageunion.io')
      })

      answer.mockResolvedValueOnce(Response.json([{ name: 'Morale', table: { '1-20': {} } }]))
      const unknown = await get('/v1/games/salvageunion/roll', { tableName: 'nope' })
      expect(unknown).toMatchObject({ status: 400, body: { code: 'NO_TABLE_MATCH' } })
      expect(logged).toHaveBeenCalledTimes(1)
    } finally {
      answer.mockRestore()
      logged.mockRestore()
    }
  })
})
