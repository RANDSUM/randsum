import { describe, expect, test } from 'claude-code/testing'

import { parseArgs, workings } from './register'
import { roll } from './roller.generated.js'

// How a /roll typed in the prompt box reaches the command: from the composer,
// in a normal-width terminal.
const typed = {
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 80 }
} as const

describe('/roll', () => {
  test('registers the command at session start', async ($, on) => {
    const registered: string[] = []
    on('command.register', (_, e) => {
      registered.push(e.name)
      return { value: { command: e.name } }
    })
    on('session.start', (_, e) => ({ cwd: e.cwd }))

    await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

    expect(registered).toEqual(['roll'])
  })

  test('rolls, pins the status line and tells Claude the result', async ($, on) => {
    const statuses: (string | undefined)[] = []
    on('ui.status', (_, e) => {
      statuses.push(e.text)
      return { value: undefined }
    })

    const ran = await $.command.run({ ...typed, command: 'roll', args: '4d6L' })

    expect(ran.text).toMatch(/^4d6L = \d+\n4d6L \[\d, \d, \d\] from \[\d, \d, \d, \d\]$/)
    expect(statuses[0]).toMatch(/^Last roll: 4d6L = \d+$/)
    expect(ran.context?.[0]).toContain('The user rolled 4d6L themselves')
  })

  test('the total stays within the dice', async $ => {
    for (const _ of Array.from({ length: 200 })) {
      const ran = await $.command.run({ ...typed, command: 'roll', args: '2d6+3' })
      const total = Number(ran.text?.match(/= (-?\d+)/)?.[1])
      expect(total).toBeGreaterThanOrEqual(5)
      expect(total).toBeLessThanOrEqual(15)
    }
  })

  test('with no notation it rolls a d20', async $ => {
    const ran = await $.command.run({ ...typed, command: 'roll', args: '' })

    expect(ran.text).toMatch(/^1d20 = \d+/)
  })

  test('bad notation explains itself and tells Claude nothing', async $ => {
    const ran = await $.command.run({ ...typed, command: 'roll', args: '4q7' })

    expect(ran.text).toContain('Could not roll 4q7')
    expect(ran.context).toBeUndefined()
  })
})

describe('parseArgs', () => {
  test('joins an operator to its sides and splits separate rolls', async () => {
    expect(parseArgs('1d20 + 5, 2d6')).toEqual(['1d20+5', '2d6'])
    expect(parseArgs('4d6 // 2')).toEqual(['4d6//2'])
    expect(parseArgs('  ')).toEqual(['1d20'])
  })

  test('commas and spaces inside braces, brackets and parentheses stay in the roll', async () => {
    expect(parseArgs('4d6R{1,2}')).toEqual(['4d6R{1,2}'])
    expect(parseArgs('{4d6,3d8}K')).toEqual(['{4d6,3d8}K'])
    expect(parseArgs('2d6[fire damage]')).toEqual(['2d6[fire damage]'])
    expect(parseArgs('2d{fire, ice}')).toEqual(['2d{fire, ice}'])
    expect(parseArgs('(1d8 + 4) * 2, 1d6')).toEqual(['(1d8 + 4)*2', '1d6'])
    expect(parseArgs('2d6 g6')).toEqual(['2d6', 'g6'])
    expect(parseArgs('1d20 z6')).toEqual(['1d20', 'z6'])
    expect(parseArgs('3d6 DD6')).toEqual(['3d6', 'DD6'])
    expect(parseArgs('d% 1d20')).toEqual(['d%', '1d20'])
    expect(parseArgs('4d6 % 3')).toEqual(['4d6%3'])
    expect(parseArgs('4d6 L')).toEqual(['4d6L'])
    expect(parseArgs('4d6 D{<2}')).toEqual(['4d6D{<2}'])
    expect(parseArgs('4d6 d{1}')).toEqual(['4d6d{1}'])
    expect(parseArgs('1d20, d{fire,ice}')).toEqual(['1d20', 'd{fire,ice}'])
  })

  test('a space joins a modifier to its die, and separates only a new roll', async () => {
    expect(parseArgs('4d6 L')).toEqual(['4d6L'])
    expect(parseArgs('4d6 D{<2}')).toEqual(['4d6D{<2}'])
    expect(parseArgs('4d6 d{1}')).toEqual(['4d6d{1}'])
    expect(parseArgs('1d20, d{fire,ice}')).toEqual(['1d20', 'd{fire,ice}'])
    expect(parseArgs('4d6 R{1,2} 1d20')).toEqual(['4d6R{1,2}', '1d20'])
    expect(parseArgs('1d20 2d6')).toEqual(['1d20', '2d6'])
    expect(parseArgs('2d6 [fire damage], 1d4')).toEqual(['2d6[fire damage]', '1d4'])
  })

  test('every split roll is notation the roller takes', async () => {
    for (const typed of ['4d6R{1,2}', '{4d6,3d8}K', '2d6[fire damage]', '2d{fire, ice}', '4d6 L']) {
      expect(() => roll(...parseArgs(typed))).not.toThrow()
    }
  })
})

describe('word dice', () => {
  test('say what they show, with no total', async $ => {
    const ran = await $.command.run({ ...typed, command: 'roll', args: '2d{fire, ice}' })
    expect(ran.text).toMatch(/^2d\{fire, ice\} = (fire|ice), (fire|ice)\n/)
    expect(ran.context?.[0]).toMatch(/the dice show (fire|ice), (fire|ice)/)
  })
})

describe('workings', () => {
  test('a plain sum adds nothing: its pools add up to the total', async () => {
    expect(workings(roll('4d6L+3'))).toEqual([])
  })

  test('parentheses and pool groups say how the dice reach the total', async () => {
    const lines = workings(roll('(1d8+4)*2'))
    expect(lines).toHaveLength(2)
    expect(lines[1]).toMatch(/^\(1d8\+4\)\*2 = \d+$/)
    expect(workings(roll('1d2*1d2'))).toHaveLength(1)
    expect(workings(roll('{1d8,1d8}K'))[0]).toMatch(
      /^\{1d8,1d8\}K \[\d+, \d+\] keeps \[\d+\] = \d+$/
    )
  })
})
