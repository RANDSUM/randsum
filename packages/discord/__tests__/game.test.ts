import { describe, expect, test } from 'bun:test'
import { inputs as dhInputs, roll as dhRoll } from '@randsum/games/daggerheart'
import { inputs as fifthInputs, roll as fifthRoll } from '@randsum/games/fifth'
import { createSeededRandom } from '@randsum/roller/random'
import { InteractionResponseType, InteractionType } from 'discord-api-types/v10'
import type { APIInteraction } from 'discord-api-types/v10'
import { commandMap, dispatchInteraction } from '../src/dispatch'
import { gameCommand, gameContainer, optionName } from '../src/game'
import { commandContext, optionsFromPayload } from '../src/options'
import { decodeReroll } from '../src/reroll'
import { accentsOf, buttonIdsOf, linesOf } from './helpers/view'

const context = (options: readonly { name: string; value: unknown }[] = []) =>
  commandContext(optionsFromPayload(options), { userDisplayName: 'Tester' })

const dh = gameCommand({
  name: 'dh',
  game: 'daggerheart',
  inputs: dhInputs,
  roll: input => dhRoll(input, { randomFn: createSeededRandom(7) })
})

describe('optionName', () => {
  test('snake cases an input', () => {
    expect(optionName('rollingWith')).toBe('rolling_with')
    expect(optionName('modifier')).toBe('modifier')
  })
})

describe('gameCommand', () => {
  test('builds its options from the spec inputs', () => {
    const json = dh.data.toJSON()
    expect(json.name).toBe('dh')
    expect(json.description).toBe('Roll Daggerheart')
    const names = (json.options ?? []).map(option => option.name)
    expect(names).toEqual([
      'modifier',
      'amplify_hope',
      'amplify_fear',
      'rolling_with',
      'difficulty',
      'reaction',
      'hidden'
    ])
    const difficulty = json.options?.find(option => option.name === 'difficulty')
    expect(difficulty).toMatchObject({ min_value: 1, max_value: 100, required: false })
    const rollingWith = json.options?.find(option => option.name === 'rolling_with')
    expect(rollingWith).toMatchObject({
      choices: [
        { name: 'Advantage', value: 'Advantage' },
        { name: 'Disadvantage', value: 'Disadvantage' }
      ]
    })
  })

  test('puts required options first', async () => {
    const { inputs, roll } = await import('@randsum/games/root-rpg')
    const root = gameCommand({ name: 'root', game: 'root-rpg', inputs, roll })
    expect(root.data.toJSON().options?.[0]).toMatchObject({ name: 'bonus', required: true })
  })

  test("replies with the roll's headline, effects and a reroll button", () => {
    const view = dh.buildView(context([{ name: 'difficulty', value: 10 }]))
    const [headline, consequence] = linesOf(view)
    expect(headline).toMatch(/^## (Critical Success!|(Success|Failure) with (Hope|Fear))/)
    expect(consequence).toMatch(/^[+−]1 (Hope|Fear|Stress)/)
    const [id] = buttonIdsOf(view)
    expect(id).toBeDefined()
    const target = decodeReroll(id ?? '')
    expect(target?.commandName).toBe('dh')
    expect(target?.options.getInteger('difficulty')).toBe(10)
  })

  test('passes only the options the user set', () => {
    const seen: unknown[] = []
    const command = gameCommand({
      name: 'fifth',
      game: 'fifth',
      inputs: fifthInputs,
      roll: input => {
        seen.push(input)
        return fifthRoll(input)
      }
    })
    command.buildView(context([{ name: 'rolling_with', value: 'Advantage' }]))
    expect(seen).toEqual([{ rollingWith: 'Advantage' }])
  })

  test('answers a slash command through the dispatcher', async () => {
    const payload = {
      type: InteractionType.ApplicationCommand,
      data: { name: 'dh', options: [{ name: 'modifier', type: 4, value: 2 }] },
      user: { username: 'tester' }
    } as unknown
    const response = await dispatchInteraction(payload as APIInteraction, commandMap([dh]))
    expect(response?.type).toBe(InteractionResponseType.ChannelMessageWithSource)
  })
})

describe('gameCommand edges', () => {
  const spec = {
    total: 0,
    result: 'done',
    rolls: []
  }

  test('a free string input gets no empty choice list', async () => {
    const { inputs, roll } = await import('@randsum/games/salvageunion')
    const tables = [{ name: 'Morale', table: { '1-20': { label: 'Hold' } } }]
    const su = gameCommand({
      name: 'su',
      game: 'salvageunion',
      inputs,
      roll: input => roll({ tableName: String(input['tableName']), tables })
    })
    const option = su.data.toJSON().options?.find(o => o.name === 'table_name')
    expect(option).toBeDefined()
    expect(option !== undefined && 'choices' in option ? option.choices : undefined).toBeUndefined()
  })

  test('a reroll keeps an explicit false whose default is true', () => {
    const seen: unknown[] = []
    const command = gameCommand({
      name: 'x',
      game: 'x',
      inputs: { loud: { type: 'boolean', default: true } },
      roll: input => {
        seen.push(input)
        return spec
      }
    })
    const view = command.buildView(context([{ name: 'loud', value: false }]))
    const target = decodeReroll(buttonIdsOf(view)[0] ?? '')
    expect(target?.options.getBoolean('loud')).toBe(false)
  })

  test("leaves out the kit's hidden option when the game has one", () => {
    const command = gameCommand({
      name: 'x',
      game: 'x',
      inputs: { hidden: { type: 'boolean', default: false } },
      roll: () => spec
    })
    const names = (command.data.toJSON().options ?? []).map(o => o.name)
    expect(names).toEqual(['hidden'])
  })
})

describe('gameContainer', () => {
  test('adds the total when the headline only contains its digits', () => {
    const [headline] = linesOf([
      gameContainer('salvageunion', { total: 2, result: { label: 'Roll 12 more' }, rolls: [] })
    ])
    expect(headline).toBe('## Roll 12 more  ·  2')
  })

  test('colours success and failure when the game knows them', () => {
    const base = { total: 12, result: 'hope', rolls: [] }
    expect(accentsOf([gameContainer('daggerheart', { ...base, success: true })])).toEqual([
      0x57f287
    ])
    expect(accentsOf([gameContainer('daggerheart', { ...base, success: false })])).toEqual([
      0xed4245
    ])
    expect(accentsOf([gameContainer('daggerheart', base, { accent: 1 })])).toEqual([1])
  })

  test('adds the total when the headline does not say it', () => {
    const [headline] = linesOf([
      gameContainer('pbta', { total: 11, result: 'strong_hit', rolls: [] })
    ])
    expect(headline).toBe('## Strong hit  ·  11')
  })
})
