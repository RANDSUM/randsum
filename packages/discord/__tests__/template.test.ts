// The starter in templates/discord-bot is not a workspace member, so it is
// copied to a temp dir beside a node_modules that links this package's own
// dependencies and its built dist, then typechecked and run as a user's copy
// would be.
import { afterAll, describe, expect, test } from 'bun:test'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { InteractionResponseType, InteractionType } from 'discord-api-types/v10'
import type { APIInteraction } from 'discord-api-types/v10'
import type { Command } from '../src/dispatch'
import { commandMap, dispatchInteraction } from '../src/dispatch'

const PACKAGE = join(import.meta.dir, '..')
const ROOT = join(PACKAGE, '..', '..')
const TEMPLATE = join(ROOT, 'templates', 'discord-bot')
const work = mkdtempSync(join(tmpdir(), 'randsum-bot-'))

const links: Readonly<Record<string, string>> = {
  '@randsum/discord': PACKAGE,
  '@randsum/games': join(PACKAGE, 'node_modules', '@randsum', 'games'),
  '@randsum/roller': join(PACKAGE, 'node_modules', '@randsum', 'roller'),
  '@discordjs/builders': join(PACKAGE, 'node_modules', '@discordjs', 'builders'),
  'discord-api-types': join(PACKAGE, 'node_modules', 'discord-api-types'),
  '@types/bun': join(ROOT, 'node_modules', '@types', 'bun')
}

cpSync(join(TEMPLATE, 'src'), join(work, 'src'), { recursive: true })
cpSync(join(TEMPLATE, 'tsconfig.json'), join(work, 'tsconfig.json'))
for (const [name, target] of Object.entries(links)) {
  const link = join(work, 'node_modules', name)
  mkdirSync(dirname(link), { recursive: true })
  symlinkSync(target, link, 'dir')
}

afterAll(() => {
  rmSync(work, { recursive: true, force: true })
})

function isCommandList(value: unknown): value is readonly Command[] {
  return Array.isArray(value)
}

describe('templates/discord-bot', () => {
  test('typechecks against the kit', () => {
    const tsc = Bun.spawnSync([join(ROOT, 'node_modules', '.bin', 'tsc'), '-p', work])
    expect(tsc.stdout.toString()).toBe('')
    expect(tsc.exitCode).toBe(0)
  })

  test('pins the kit and games at versions that exist here', () => {
    const template: { dependencies: Record<string, string> } = JSON.parse(
      readFileSync(join(TEMPLATE, 'package.json'), 'utf8')
    )
    const own: { version: string } = JSON.parse(readFileSync(join(PACKAGE, 'package.json'), 'utf8'))
    const major = (range: string | undefined): string =>
      (range ?? '').replace(/^\^/, '').split('.')[0] ?? ''
    // 0.x: a caret range pins the minor, so 0.0.0 before the first release is allowed.
    expect(['0', major(own.version)]).toContain(major(template.dependencies['@randsum/discord']))
    for (const name of ['games', 'roller']) {
      const workspace: { version: string } = JSON.parse(
        readFileSync(join(ROOT, 'packages', name, 'package.json'), 'utf8')
      )
      expect(major(template.dependencies[`@randsum/${name}`])).toBe(major(workspace.version))
    }
  })

  test('answers /roll and /dh', async () => {
    const bot: { commands: unknown } = await import(join(work, 'src', 'bot.ts'))
    if (!isCommandList(bot.commands)) throw new Error('no commands')
    const commands = commandMap(bot.commands)
    expect([...commands.keys()]).toEqual(['roll', 'dh'])
    for (const [name, options] of [
      ['roll', [{ name: 'notation', type: 3, value: '4d6L' }]],
      ['dh', [{ name: 'difficulty', type: 4, value: 12 }]]
    ] as const) {
      const payload: unknown = {
        type: InteractionType.ApplicationCommand,
        data: { name, options },
        user: { username: 'tester' }
      }
      const response = await dispatchInteraction(payload as APIInteraction, commands)
      expect(response?.type).toBe(InteractionResponseType.ChannelMessageWithSource)
      expect(JSON.stringify(response)).not.toContain('Something went wrong')
    }
  })
  test('/roll takes as many pools as a message holds, and refuses more', async () => {
    const bot: { commands: unknown } = await import(join(work, 'src', 'bot.ts'))
    if (!isCommandList(bot.commands)) throw new Error('no commands')
    const commands = commandMap(bot.commands)
    const reply = async (value: string): Promise<string> => {
      const payload: unknown = {
        type: InteractionType.ApplicationCommand,
        data: { name: 'roll', options: [{ name: 'notation', type: 3, value }] },
        user: { username: 'tester' }
      }
      return JSON.stringify(await dispatchInteraction(payload as APIInteraction, commands))
    }
    const full = await reply('4d6Lx7')
    expect(full).not.toContain('At most')
    // Every component has a numeric type, and so does the response around them
    expect(full.match(/"type":\d/g)?.length ?? 0).toBeLessThanOrEqual(41)
    expect(full.match(/"custom_id"/g)).toHaveLength(1)
    expect(await reply('4d6Lx8')).toContain('At most 7 pools')
    expect(await reply('101d6')).toContain('At most 100 dice')
  })
})
