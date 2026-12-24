/**
 * Covers the shared Components V2 renderer against the REAL trace engine.
 *
 * `renderTrace` is a thin mapping over a record's `steps`.
 *
 * The records below are literal fixtures copied from real `roll()` output
 * rather than produced by calling `roll()` here. Two reasons: a live roll is
 * random, so an assertion about which die was struck through would be flaky;
 * and sibling test files call `mock.module('@randsum/roller', ...)`, which
 * leaks across files and made `roll()` return `undefined` in this one.
 */
import { describe, expect, test } from 'bun:test'
import { CUSTOM_ID_LIMIT } from '../src/reroll'
import { renderFacts, renderTrace, rollContainer } from '../src/view'
import type { TraceableRollRecord } from '../src/view'
import { accentsOf, buttonIdsOf, linesOf, textOf } from './helpers/view'

/** Real `roll('4d6L')` output: one die dropped. */
const DROP_RECORD: TraceableRollRecord = {
  steps: [
    {
      kind: 'rolls',
      notation: '4d6',
      description: 'Roll 4 6-sided dice',
      unchanged: [1, 4, 2, 6],
      removed: [],
      added: [],
      pool: [1, 4, 2, 6],
      origins: [null, null, null, null]
    },
    {
      kind: 'rolls',
      modifier: 'drop',
      notation: 'L',
      description: 'Drop lowest',
      unchanged: [4, 2, 6],
      removed: [1],
      added: [],
      pool: [4, 2, 6],
      origins: [1, 2, 3]
    }
  ],
  rolls: [4, 2, 6],
  total: 12
}

/** Real `roll('2d6+3')` output: dice untouched, arithmetic applied. */
const ARITHMETIC_RECORD: TraceableRollRecord = {
  steps: [
    {
      kind: 'rolls',
      notation: '2d6',
      description: 'Roll 2 6-sided dice',
      unchanged: [3, 5],
      removed: [],
      added: [],
      pool: [3, 5],
      origins: [null, null]
    },
    { kind: 'arithmetic', modifier: 'plus', notation: '+3', description: 'Add 3', value: 3 }
  ],
  rolls: [3, 5],
  total: 11
}

/** Real `roll('4d6R{<6}')` output: two dice rerolled into sixes. */
const REROLL_RECORD: TraceableRollRecord = {
  steps: [
    {
      kind: 'rolls',
      notation: '4d6',
      description: 'Roll 4 6-sided dice',
      unchanged: [2, 6, 2, 6],
      removed: [],
      added: [],
      pool: [2, 6, 2, 6],
      origins: [null, null, null, null]
    },
    {
      kind: 'rolls',
      modifier: 'reroll',
      notation: 'R{<6}',
      description: 'Reroll less than 6',
      unchanged: [6, 6],
      removed: [2, 2],
      added: [6, 6],
      pool: [6, 6, 6, 6],
      origins: [0, 1, 2, 3],
      replacements: [
        { from: 2, to: 6 },
        { from: 2, to: 6 }
      ]
    }
  ],
  rolls: [6, 6, 6, 6],
  total: 24
}

/** Real `roll('2d6')` output: nothing modified it. */
const PLAIN_RECORD: TraceableRollRecord = {
  steps: [
    {
      kind: 'rolls',
      notation: '2d6',
      description: 'Roll 2 6-sided dice',
      unchanged: [4, 5],
      removed: [],
      added: [],
      pool: [4, 5],
      origins: [null, null]
    }
  ],
  rolls: [4, 5],
  total: 9
}

describe('renderTrace', () => {
  test('an unmodified pool renders exactly one line, with no total', () => {
    // With nothing but the roll there is no arithmetic to summarise. So a plain 2d6 gets one line, and
    // the total reaches the reader through the headline instead. Pinned here
    // because a renderer that assumed a trailing total would silently print
    // nothing for the bot's single most common roll.
    const lines = renderTrace(PLAIN_RECORD)
    expect(lines).toEqual(['**Rolled**  4 5'])
  })

  test('a dropped die is struck through and the kept dice are not', () => {
    expect(renderTrace(DROP_RECORD)).toEqual([
      '**Rolled**  1 4 2 6',
      '**Drop lowest**  ~~1~~ 4 2 6',
      '4 + 2 + 6  **= 12**'
    ])
  })

  test('a reroll marks the replaced dice struck and the new dice bold', () => {
    // The information the old renderer lost entirely: two parallel plain lists
    // showed [2,6,2,6] and [6,6,6,6] with nothing saying which changed.
    expect(renderTrace(REROLL_RECORD)).toEqual([
      '**Rolled**  2 6 2 6',
      '**Reroll less than 6**  ~~2~~ ~~2~~ **6** **6** 6 6',
      '6 + 6 + 6 + 6  **= 24**'
    ])
  })

  test('arithmetic appears as its own step, not folded into the dice', () => {
    expect(renderTrace(ARITHMETIC_RECORD)).toEqual([
      '**Rolled**  3 5',
      '**Add 3**  +3',
      '3 + 5 + 3  **= 11**'
    ])
  })
})

describe('renderFacts', () => {
  test('joins label/value pairs into the line that replaces the field grid', () => {
    expect(
      renderFacts([
        { label: 'Stat', value: '+2' },
        { label: 'Forward', value: '+1' }
      ])
    ).toBe('**Stat** +2  ·  **Forward** +1')
  })
})

describe('rollContainer', () => {
  const base = { accent: 0x4fb3a5, headline: '◆ Strong Hit' }

  test('the headline is an h2, which only Components V2 can render', () => {
    expect(linesOf([rollContainer(base)])[0]).toBe('## ◆ Strong Hit')
  })

  test('the accent is whatever the caller passed, not a constant', () => {
    expect(accentsOf([rollContainer({ ...base, accent: 0xb01b2e })])[0]).toBe(0xb01b2e)
  })

  test('attribution is always present, even with no derivation', () => {
    expect(textOf([rollContainer(base)])).toContain('-# Dice by RANDSUM')
  })

  test('a bot names its own attribution', () => {
    expect(textOf([rollContainer({ ...base, footer: 'My bot' })])).toContain('-# My bot')
  })

  test('a derivation is prefixed to the attribution as subtext', () => {
    const text = textOf([rollContainer({ ...base, derivation: '2d6(4,5) +2 = 11' })])
    expect(text).toContain('-# 2d6(4,5) +2 = 11 · Dice by RANDSUM')
  })

  test('a reroll button is attached beside the headline when an id is given', () => {
    const view = [rollContainer({ ...base, body: ['dice'], rerollId: 'reroll:roll:2d6' })]
    expect(buttonIdsOf(view)).toEqual(['reroll:roll:2d6'])
  })

  test('an over-long custom_id drops the button rather than sending an invalid one', () => {
    // Discord rejects the whole message when a component exceeds the limit, so
    // silently losing the button is the only safe failure.
    const view = [
      rollContainer({ ...base, body: ['dice'], rerollId: 'r'.repeat(CUSTOM_ID_LIMIT + 1) })
    ]
    expect(buttonIdsOf(view)).toEqual([])
    expect(textOf(view)).toContain('dice')
  })

  test('a body-less container still gets its button, beside the headline', () => {
    const view = [rollContainer({ ...base, rerollId: 'reroll:x' })]
    expect(buttonIdsOf(view)).toEqual(['reroll:x'])
    expect(linesOf(view).length).toBeGreaterThan(0)
  })
})
