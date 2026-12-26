import { beforeEach, describe, expect, mock, test } from 'bun:test'
import { makeContext } from './lib/context.js'
import {
  accentsOf,
  buttonIdsOf,
  characterCountOf,
  componentCountOf,
  linesOf,
  textOf
} from '../lib/view.js'
import type { RollView } from '../../src/types.js'
import type { RollStep } from '@randsum/roller'

/** A record's first step: the dice as rolled. */
function rolled(notation: string, dice: readonly number[]): RollStep {
  return {
    kind: 'rolls',
    notation,
    description: notation,
    unchanged: dice,
    removed: [],
    added: [],
    pool: dice,
    origins: dice.map(() => null)
  }
}

/** A drop step: the dice kept and the dice dropped. */
function dropped(
  kept: readonly number[],
  removed: readonly number[],
  notation = 'L',
  description = 'Drop lowest'
): RollStep {
  return {
    kind: 'rolls',
    modifier: 'drop',
    notation,
    description,
    unchanged: kept,
    removed,
    added: [],
    pool: kept,
    origins: kept.map((_, i) => i)
  }
}

// Import real roller implementations — no discord.js mocking needed.
const {
  roll: realRoll,
  isDiceNotation,
  notation: realNotation,
  validateNotation,
  validateFinite,
  validateRange,
  RandsumError,
  NotationParseError,
  ModifierError,
  ValidationError,
  RollError,
  ERROR_CODES,
  suggestNotationFix
} = await import('@randsum/roller')

// Mock functions delegate to real implementations by default.
const mockNotation = mock((...args: Parameters<typeof realNotation>) => realNotation(...args))
const mockRoll = mock(
  (
    ...args: Parameters<typeof realRoll>
  ): {
    total: number | null
    result?: unknown
    rolls: unknown[]
  } => realRoll(...args)
)

void mock.module('@randsum/roller', () => ({
  roll: mockRoll,
  notation: mockNotation,
  validateFinite,
  validateRange,
  isDiceNotation,
  validateNotation,
  suggestNotationFix,
  RandsumError,
  NotationParseError,
  ModifierError,
  ValidationError,
  RollError,
  ERROR_CODES
}))

void mock.module('@randsum/roller/roll', () => ({
  roll: mockRoll
}))

void mock.module('@randsum/roller/validate', () => ({
  notation: mockNotation,
  isDiceNotation,
  validateNotation,
  validateFinite,
  validateRange
}))

const { rollCommand } = await import('../../src/commands/roll.js')

function render(notation: string): RollView {
  return rollCommand.buildView(makeContext([{ name: 'notation', value: notation }]))
}

beforeEach(() => {
  // `mockReset` rather than `mockClear`: clear keeps queued one-shot
  // implementations, so a `mockImplementationOnce` left unconsumed by a test
  // that threw early would silently be picked up by the next test.
  mockNotation
    .mockReset()
    .mockImplementation((...args: Parameters<typeof realNotation>) => realNotation(...args))
  mockRoll
    .mockReset()
    .mockImplementation((...args: Parameters<typeof realRoll>) => realRoll(...args))
})

describe('rollCommand', () => {
  test('happy path: valid notation calls roll and renders the total', () => {
    mockRoll.mockImplementationOnce(() => ({
      total: 15,
      result: ['8', '7'],
      rolls: [{ initialRolls: [8, 7], rolls: [8, 7], parameters: {}, steps: [] }]
    }))
    const view = render('2d6')
    expect(mockRoll).toHaveBeenCalledTimes(1)
    expect(linesOf(view)[0]).toBe('## 15')
    expect(textOf(view)).toContain('2d6')
  })

  test('dice with words on them lead with the words, not a total', () => {
    const lines = linesOf(render('2d{fire,fire}'))
    expect(lines[0]).toBe('## fire, fire')
    expect(lines.join('\n')).not.toContain('```')
  })

  test('invalid notation: throws before roll is reached', () => {
    // Validation runs first, so a bad notation must never make it to the
    // engine. The dispatcher turns this throw into an "Error" embed.
    mockNotation.mockImplementationOnce(() => {
      throw new Error('Invalid')
    })
    expect(() => render('garbage')).toThrow('Invalid')
    expect(mockRoll).not.toHaveBeenCalled()
  })

  test('roll throws: the failure propagates to the dispatcher', () => {
    mockRoll.mockImplementationOnce(() => {
      throw new Error('Roll failed')
    })
    expect(() => render('1d20')).toThrow('Roll failed')
  })

  test('unmodified pool: dice render plain, with no drop marking', () => {
    mockRoll.mockImplementationOnce(() => ({
      total: 5,
      rolls: [
        {
          notation: '1d6',
          description: ['Roll 1 6-sided die'],
          total: 5,
          initialRolls: [5],
          rolls: [5],
          parameters: {},
          steps: [rolled('1d6', [5])],
          appliedTotal: 5
        }
      ]
    }))
    const text = textOf(render('1d6'))
    expect(text).toContain('## 5')
    expect(text).toContain('```\n1d6  5\n```')
    expect(text).not.toContain('Result')
  })

  test('modified pool: each die keeps its lane down to the = total row', () => {
    // The old renderer printed "Initial Rolls" and "Modified Rolls" as two
    // plain lists and left the reader to diff them. The dropped 1 shows on the
    // step that took it and is missing from Result.
    mockRoll.mockImplementationOnce(() => ({
      total: 9,
      rolls: [
        {
          notation: '3d6L',
          description: ['Roll 3 6-sided dice', 'Drop lowest'],
          total: 9,
          initialRolls: [4, 5, 1],
          rolls: [4, 5],
          parameters: {},
          steps: [rolled('3d6', [4, 5, 1]), dropped([4, 5], [1])],
          appliedTotal: 9
        }
      ]
    }))
    const text = textOf(render('3d6L'))
    expect(text).toContain(
      '3d6  4  5  1\nL    │  │  1\n────────────\n= 9  4  5\n```\n-# `L` Drop lowest'
    )
  })

  test('a pool too wide for lanes falls back to the step trace', () => {
    const dice = Array.from({ length: 20 }, (_, i) => (i % 6) + 1)
    mockRoll.mockImplementationOnce(() => ({
      total: 70,
      rolls: [
        {
          notation: '20d6',
          description: ['Roll 20 6-sided dice'],
          total: 70,
          initialRolls: dice,
          rolls: dice,
          parameters: {},
          steps: [rolled('20d6', dice)],
          appliedTotal: 70
        }
      ]
    }))
    const text = textOf(render('20d6'))
    expect(text).not.toContain('```')
    expect(text).toContain('**Rolled**')
  })

  test("the roller's own description explains what the notation meant", () => {
    // `record.description` is generated on every roll and was never rendered.
    mockRoll.mockImplementationOnce(() => ({
      total: 9,
      rolls: [
        {
          notation: '3d6L',
          description: ['Roll 3 6-sided dice', 'Drop lowest'],
          total: 9,
          initialRolls: [4, 5, 1],
          rolls: [4, 5],
          parameters: {},
          steps: [rolled('3d6', [4, 5, 1]), dropped([4, 5], [1])],
          appliedTotal: 9
        }
      ]
    }))
    expect(textOf(render('3d6L'))).toContain('Roll 3 6-sided dice · Drop lowest')
  })

  test('a repeat renders every pool, plus a total container', () => {
    // The regression this guards: the renderer read `rolls[0]` only, so a
    // second pool's dice were invisible while its total was still reported.
    mockRoll.mockImplementationOnce(() => ({
      total: 14,
      rolls: [
        {
          notation: '4d6L',
          description: [],
          total: 7,
          initialRolls: [3, 4],
          rolls: [3, 4],
          parameters: {},
          steps: [rolled('4d6', [3, 4])],
          appliedTotal: 7
        },
        {
          notation: '4d6L',
          description: [],
          total: 7,
          initialRolls: [7],
          rolls: [7],
          parameters: {},
          steps: [rolled('4d6', [7])],
          appliedTotal: 7
        }
      ]
    }))
    const view = render('4d6Lx2')
    expect(view).toHaveLength(3) // two pools plus the total
    const text = textOf(view)
    expect(text).toContain('## 4d6L  ·  7')
    expect(text).toContain('## = 14')
  })

  test('a large repeat stays under the 40-component cap', () => {
    // The regression this guards, and the reason the previous version of this
    // test did not: it asserted `view.length <= 9`, which is the CONTAINER
    // count. That passes at 53 components. `4d6Lx6` shipped 41 and Discord
    // rejected the message outright — the six-ability-score idiom, broken.
    mockRoll.mockImplementationOnce(() => ({
      total: 60,
      rolls: Array.from({ length: 20 }, () => ({
        notation: '3d6',
        description: [],
        total: 3,
        initialRolls: [1, 1, 1],
        rolls: [1, 1, 1],
        parameters: {},
        steps: [rolled('3d6', [1, 1, 1])],
        appliedTotal: 3
      }))
    }))
    const view = render('3d6x20')
    expect(componentCountOf(view)).toBeLessThanOrEqual(40)
    expect(textOf(view)).toContain('further pools not shown')
  })

  test('a huge pool stays under the character budget', () => {
    // Not bounded by MAX_POOLS: the roller allows 1000 dice per pool, so
    // `300d100x8` measured at 7850 characters against a ~4000 budget.
    mockRoll.mockImplementationOnce(() => ({
      total: 120000,
      rolls: Array.from({ length: 8 }, () => ({
        notation: '300d100',
        description: [],
        total: 15000,
        initialRolls: Array.from({ length: 300 }, () => 100),
        rolls: Array.from({ length: 300 }, () => 100),
        parameters: {},
        steps: [],
        appliedTotal: 15000
      }))
    }))
    const view = render('120d100x8')
    expect(characterCountOf(view)).toBeLessThanOrEqual(4000)
    expect(componentCountOf(view)).toBeLessThanOrEqual(40)
  })

  test('a long headline and description are counted, not estimated', () => {
    // The regression this guards. The previous guard charged a flat 160
    // characters per container for headline, description and derivation and
    // measured only the trace lines. A pool whose notation and description are
    // both long costs 685 on its own, so the estimate under-counted by 4x and
    // `4d1000R{=1..=200}x6` shipped 8416 characters into a rejected message.
    const longNotation = `4d1000R{${Array.from({ length: 60 }, (_, index) => `=${index + 1}`).join(',')}}`
    mockRoll.mockImplementationOnce(() => ({
      total: 24000,
      rolls: Array.from({ length: 6 }, () => ({
        notation: longNotation,
        description: [`Roll 4 1000-sided dice`, `Reroll any of [${'1, '.repeat(200)}]`],
        total: 4000,
        initialRolls: [1000, 1000, 1000, 1000],
        rolls: [1000, 1000, 1000, 1000],
        parameters: {},
        steps: [],
        appliedTotal: 4000
      }))
    }))
    const view = render(`${longNotation}x6`)
    expect(characterCountOf(view)).toBeLessThanOrEqual(4000)
    expect(componentCountOf(view)).toBeLessThanOrEqual(40)
  })

  test('a single pool over the budget on its own has its body clamped', () => {
    // There is no later pool to drop, so the only lever left is the body.
    // `1000d1000L500` measured at 4100 characters and reached the user as the
    // dispatcher's "Something went wrong" instead of a roll.
    mockRoll.mockImplementationOnce(() => ({
      total: 500000,
      rolls: [
        {
          notation: '1000d1000L500',
          description: ['Roll 1000 1000-sided dice', 'Drop lowest 500'],
          total: 500000,
          initialRolls: Array.from({ length: 1000 }, () => 1000),
          rolls: Array.from({ length: 500 }, () => 1000),
          parameters: {},
          steps: [
            rolled(
              '1000d1000',
              Array.from({ length: 1000 }, () => 1000)
            ),
            dropped(
              Array.from({ length: 500 }, () => 1000),
              Array.from({ length: 500 }, () => 1000),
              'L500',
              'Drop lowest 500'
            )
          ],
          appliedTotal: 500000
        }
      ]
    }))
    const view = render('1000d1000L500')
    expect(view).toHaveLength(1)
    expect(characterCountOf(view)).toBeLessThanOrEqual(4000)
    expect(textOf(view)).toContain('truncated')
  })

  test('a very long notation is echoed in shortened form', () => {
    // The derivation line echoes the notation verbatim, and a 900-character
    // reroll set is valid notation — so the echo alone claimed a quarter of the
    // budget for a roll that was perfectly fine.
    const long = `1d1000R{${Array.from({ length: 200 }, (_, index) => `=${index + 1}`).join(',')}}`
    mockRoll.mockImplementationOnce(() => ({
      total: 1503,
      rolls: [
        {
          notation: '1d6',
          description: [],
          total: 1503,
          initialRolls: [3],
          rolls: [3],
          parameters: {},
          steps: [rolled('1d6', [3])],
          appliedTotal: 1503
        }
      ]
    }))
    const view = render(long)
    expect(characterCountOf(view)).toBeLessThanOrEqual(4000)
    expect(textOf(view)).toContain('…')
  })

  test('a single over-long pool is rendered rather than dropped', () => {
    // One pool is the whole answer to what the user asked; dropping it would
    // leave a container reporting a total with no dice at all.
    mockRoll.mockImplementationOnce(() => ({
      total: 100000,
      rolls: [
        {
          notation: '1000d1000',
          description: [],
          total: 100000,
          initialRolls: Array.from({ length: 1000 }, () => 1000),
          rolls: Array.from({ length: 1000 }, () => 1000),
          parameters: {},
          steps: [],
          appliedTotal: 100000
        }
      ]
    }))
    expect(render('1000d1000')).toHaveLength(1)
  })

  test('the accent is the brand colour, not an outcome tier', () => {
    // `/roll` has no outcome, so unlike the game commands its accent is
    // identity rather than signal.
    mockRoll.mockImplementationOnce(() => ({
      total: 4,
      rolls: [
        {
          notation: '1d6',
          description: [],
          total: 4,
          initialRolls: [4],
          rolls: [4],
          parameters: {},
          steps: [rolled('1d6', [4])],
          appliedTotal: 4
        }
      ]
    }))
    expect(accentsOf(render('1d6'))[0]).toBe(0x5865f2)
  })

  test('a reroll button carries the notation, on the first container only', () => {
    mockRoll.mockImplementationOnce(() => ({
      total: 4,
      rolls: [
        {
          notation: '2d6',
          description: [],
          total: 4,
          initialRolls: [4],
          rolls: [4],
          parameters: {},
          steps: [rolled('2d6', [4])],
          appliedTotal: 4
        }
      ]
    }))
    expect(buttonIdsOf(render('2d6'))).toEqual(['r:roll:notation=2d6'])
  })

  test('an over-long notation drops the reroll button rather than sending an invalid id', () => {
    // A real, valid notation that is simply too long to round-trip: an
    // annotation label pushes it past the 100-character custom_id ceiling.
    const long = `2d6+3[${'a'.repeat(95)}]`
    mockRoll.mockImplementationOnce(() => ({
      total: 7,
      rolls: [
        {
          notation: '2d6',
          description: [],
          total: 7,
          initialRolls: [3, 4],
          rolls: [3, 4],
          parameters: {},
          steps: [rolled('2d6', [3, 4])],
          appliedTotal: 7
        }
      ]
    }))
    expect(buttonIdsOf(render(long))).toEqual([])
  })

  test('an empty roll result renders nothing rather than an empty container', () => {
    mockRoll.mockImplementationOnce(() => ({ total: 0, rolls: [] }))
    expect(render('1d6')).toHaveLength(0)
  })
})
