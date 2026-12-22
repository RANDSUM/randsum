import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GAME_INPUTS } from '../src/tools/rollGame'

const root = join(import.meta.dir, '../../..')

/** Every table that lists what each game takes; one that lags hides an input from its reader. */
const TABLES = [
  'packages/mcp/README.md',
  'apps/site/src/content/docs/tools/mcp.mdx',
  'apps/site/src/content/docs/api/games.mdx',
  'apps/site/src/content/docs/games/introduction.mdx'
] as const

const games = Object.entries(GAME_INPUTS).map(([game, inputs]) => ({
  game,
  names: Object.keys(inputs)
}))

const missing = (text: string, names: readonly string[]): readonly string[] =>
  names.filter(name => !text.includes(`\`${name}\``))

describe.each(TABLES)('%s', file => {
  const lines = readFileSync(join(root, file), 'utf8').split('\n')

  test.each(games)('lists every $game input', ({ game, names }) => {
    const row = lines.find(line => /^\| \[?`/.test(line) && line.split('`')[1] === game) ?? ''
    expect(missing(row, names)).toEqual([])
  })
})

describe('the plugin GAME_SYSTEMS.md', () => {
  const text = readFileSync(
    join(root, 'plugins/randsum/skills/dice-rolling/references/GAME_SYSTEMS.md'),
    'utf8'
  )

  test.each(games)('lists every $game input', ({ game, names }) => {
    const section = text.split(/^## /m).find(part => part.split('\n')[0]?.includes(`\`${game}\``))
    expect(missing(section ?? '', names)).toEqual([])
  })
})
