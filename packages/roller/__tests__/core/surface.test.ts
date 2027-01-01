// Corner cases of roller's public functions that the conformance suite does not
// reach: roll arguments, read-only notation helpers, tokens for display, replay
// sources, limits and each record's steps. Notation semantics are the conformance suite's.
import { describe, expect, test } from 'bun:test'
import { roll } from '../../src/roll'
import { notation, validateNotation } from '../../src/validate'
import { tokenize } from '../../src/tokenize'
import { notationToOptions } from '../../src/core/notation'
import { createReplayRandom, createSeededRandom } from '../../src/random'
import { createQueueRandom } from '../../test-utils/src/queueRandom'
import { cappedRandom, exceedsLimits } from '../../src/results'
import type { RollStep } from '../../src/types'
import { NotationParseError, RollError, ValidationError } from '../../src/errors'
import {
  validateFinite,
  validateInteger,
  validateNonNegative,
  validateRange
} from '../../src/validate'
import type { DiceNotation, ModifierOptions } from '../../src/notation/types'

const seeded = (): { randomFn: ReturnType<typeof createSeededRandom> } => ({
  randomFn: createSeededRandom(1)
})

describe('roll arguments', () => {
  test.each<[string, ModifierOptions, string[]]>([
    ['4d6!o{6}', { explodeOnce: { exact: [6] } }, ['Explode each die showing 6 once']],
    ['4d6!!{>4}', { compound: { greaterThan: 4 } }, ['Compound dice showing more than 4']],
    ['4d6!p{6}', { penetrate: { exact: [6] } }, ['Penetrate dice showing 6']],
    ['4d6U{1}', { unique: { notUnique: [1] } }, ['Reroll repeated values except 1']],
    ['4d6R{<=2}', { reroll: { lessThanOrEqual: 2 } }, ['Reroll dice showing 2 or less']],
    ['4d6!{>=5}', { explode: { greaterThanOrEqual: 5 } }, ['Explode dice showing 5 or more']]
  ])('%s shows its modifiers as an object and in words', (written, modifiers, described) => {
    const [record] = roll(written as DiceNotation, seeded()).rolls
    expect(record?.parameters.modifiers).toEqual(modifiers)
    expect(String(record?.notation)).toBe(written)
    expect(record?.description).toEqual(['Roll 4 6-sided dice', ...described])
  })

  test('a number is one die of that many sides', () => {
    const [record] = roll(20, seeded()).rolls
    expect(String(record?.notation)).toBe('1d20')
    expect(record?.argument).toBe(20)
  })

  test.each([0, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY])(
    '%p sides is a validation error',
    sides => {
      expect(() => roll(sides)).toThrow(ValidationError)
    }
  )

  test('an object is not a roll argument', () => {
    const options = { sides: 6, quantity: 4 } as unknown
    expect(() => roll(options as number)).toThrow(/dice notation or a whole number of sides/)
  })

  test('string faces have no total to combine', () => {
    expect(() => roll('2d{a,b}', 20)).toThrow(/Cannot combine/)
  })

  test('string faces report no total, in the result or its record (RDN 4.2)', () => {
    const result = roll('2d{a,b}', seeded())
    expect(result.total).toBeNull()
    expect(result.rolls[0]?.total).toBeNull()
    expect(result.rolls[0]?.appliedTotal).toBeNull()
    expect(result.values.every(v => v === 'a' || v === 'b')).toBe(true)
    // A list mixing numbers and words is string faces too
    expect(roll('2d{1,a}', seeded()).total).toBeNull()
  })

  test('a roll needs an argument', () => {
    // @ts-expect-error: roll() takes at least one argument
    expect(() => roll()).toThrow(ValidationError)
    // @ts-expect-error: a config alone is not a roll
    expect(() => roll(seeded())).toThrow(ValidationError)
  })

  test('rolls[] holds each die expression with its sign; expressions holds the arithmetic between them', () => {
    const sum = roll('1d8-1d4+2', seeded())
    expect(sum.rolls.map(r => r.parameters.arithmetic)).toEqual(['add', 'subtract'])
    expect(sum.rolls.reduce((t, r) => t + (r.appliedTotal ?? 0), 0)).toBe(sum.total ?? Number.NaN)
    const product = roll('1d6*1d6', seeded())
    expect(product.expressions[0]?.kind).toBe('operation')
    expect(product.expressions[0]?.value).toBe(product.total)
  })
})

describe('read-only notation', () => {
  test('an annotation after a number names the die expression before it, wherever it sits', () => {
    const labels = (n: string): (string | undefined)[] => notationToOptions(n).map(o => o.label)
    expect(labels('1d6+2[a]')).toEqual(['a'])
    expect(labels('(1d6+2[a])')).toEqual(['a'])
    expect(labels('{1d6+2[a],1d8}')).toEqual(['a', undefined])
    expect(labels('-(1d6)+2[a]')).toEqual(['a'])
    expect(labels('floor((1d6+2[a])/2)')).toEqual(['a'])
  })

  test.each([
    ['2[a]', /none comes before it/],
    ['{1d6,1d8', /ends where more is expected/],
    ['2d{a,b}+2d{c,d}', /nothing else may join them/],
    ['1000000d6', /at most 10000 dice/]
  ])('%s is invalid', (n, message) => {
    const result = validateNotation(n)
    expect(result.valid).toBe(false)
    if (!result.valid) expect(result.error.message).toMatch(message)
  })

  test('a value that is not a string is invalid', () => {
    const five: unknown = 5
    expect(validateNotation(five as string).valid).toBe(false)
  })

  test('notation() names the reason, the position and a fix', () => {
    expect(notation('4d6L')).toBe('4d6L')
    try {
      notation('1d20+')
      throw new Error('expected a throw')
    } catch (error) {
      expect(error).toBeInstanceOf(NotationParseError)
      const parseError = error as NotationParseError
      expect(parseError.suggestion).toBe('1d20')
    }
    expect(() => notation('nope')).toThrow(/Unexpected "n" at position 0/)
  })
})

describe('tokenize', () => {
  const view = (n: string): string[] => tokenize(n).map(t => `${t.text}|${t.key}|${t.description}`)

  test('an operator and its number are one token, as is a sign and its die', () => {
    expect(view('-1d6+5*2')).toEqual([
      '-1d6|xDN|Roll 1 6-sided die',
      '+5|+|Add 5',
      '*2|*|Multiply dice by 2'
    ])
  })

  test('whitespace and text the lexer cannot read get their own tokens', () => {
    expect(view('2d6 + 3')).toEqual([
      '2d6|xDN|Roll 2 6-sided dice',
      ' | | ',
      '+|+|+',
      ' | | ',
      '3|N|3'
    ])
    expect(tokenize('1d6]').at(-1)).toMatchObject({ text: ']', category: 'unknown' })
    // Arithmetic and rounding functions have no modifier verb: they scale the total
    expect(tokenize('floor(1d6/2)+5*2//3%4').map(t => t.category)).toEqual([
      'Scale',
      'Core',
      'Scale',
      'Scale',
      'Scale',
      'Scale',
      'Scale',
      'Scale'
    ])
    expect(tokenize('d')).toEqual([
      { text: 'd', key: 'unknown', category: 'unknown', start: 0, end: 1, description: '' }
    ])
  })

  test('special dice, Foundry forms and modifiers a pool cannot take are still described', () => {
    expect(view('4dF')).toEqual(['4dF|dF|Fate die: 4dF'])
    expect(view('1d%')).toEqual(['1d%|d%|Percentile die (d100)'])
    expect(view('5d10x10')[1]).toBe('x10|xN|x10')
    expect(view('5d10x10cs>=8')[1]).toBe('x10|!|Explode dice showing 10')
    expect(view('3d6rr1')[1]).toBe('rr1|R{..}|Reroll dice showing 1')
    expect(view('4d6dh')[1]).toBe('dh|H|Drop the highest die')
    expect(view('1d20ms<15')[1]).toBe('ms<15|ms{<..}|Subtract the total from 15')
    expect(view('3DD6L')[1]).toBe('L|L|Drop the lowest die')
    expect(view('3d6sa')[1]).toBe('sa|sort|Sort the dice from lowest to highest')
  })

  test('categories come from the lexicon', () => {
    expect(tokenize('{1d6,1d8}kh]').map(t => t.category)).toEqual([
      'Filter',
      'Core',
      'Filter',
      'Core',
      'Filter',
      'Filter',
      'unknown'
    ])
  })
})

describe('random sources', () => {
  test('a roll records its draws, and replaying them repeats it', () => {
    const notations = [
      '4d6L+2',
      '3d6!R{1}',
      '1d20+4dF',
      '2d{a,b,c}',
      'floor(1d20/3)',
      '3z6U',
      '10d10S{7}'
    ]
    for (const n of notations) {
      const first = roll(n as DiceNotation, { randomFn: createSeededRandom(7) })
      const again = roll(n as DiceNotation, { randomFn: createReplayRandom(first.draws) })
      expect(again).toEqual(first)
    }
  })

  test('createReplayRandom refuses what it cannot replay', () => {
    expect(() => createReplayRandom([])({ sides: 6 })).toThrow(RollError)
    expect(() => createReplayRandom([])({ sides: 6 })).toThrow(/exhausted/)
    expect(() => createReplayRandom([1])()).toThrow(/named no die/)
    expect(() => createReplayRandom([7])({ sides: 6 })).toThrow(/not a face/)
    expect(createReplayRandom([0])({ sides: 3, faces: [-1, 0, 1] })).toBeCloseTo(1 / 3)
  })

  test('a source that answers outside [0, 1) is a roll error', () => {
    expect(() => roll('4d6', { randomFn: () => 1 })).toThrow(RollError)
    expect(() => roll('4d6', { randomFn: () => Number.NaN })).toThrow(/answered NaN/)
  })

  test('cappedRandom stops a roll past its draws', () => {
    expect(() => roll('10d6', { randomFn: cappedRandom(5) })).toThrow(/more than 5 random draws/)
  })
})

describe('limits', () => {
  test('exceedsLimits counts pools and dice across repeats', () => {
    expect(exceedsLimits('1d6x5', { maxPools: 4 })).toBe(
      'At most 4 pools in a roll, counting repeats.'
    )
    expect(exceedsLimits('3d6x5', { maxTotalDice: 10 })).toBe(
      'At most 10 dice in a roll, counting repeats.'
    )
  })

  test('the public validators', () => {
    expect(() => validateInteger(1.5, 'n')).toThrow('n must be an integer, received: 1.5')
    expect(() => validateRange(9, 1, 6, 'n')).toThrow('n must be between 1 and 6, received: 9')
    expect(() => validateNonNegative(-1, 'n')).toThrow('n must be non-negative, received: -1')
    expect(() => validateFinite(Number.POSITIVE_INFINITY, 'n')).toThrow(
      'n must be a finite number, received: Infinity'
    )
    expect(() => validateRange(3, 1, 6, 'n')).not.toThrow()
  })
})

describe('steps on real rolls', () => {
  const steps = (n: string, draws: number[], sides = 6): RollStep[] => {
    const record = roll(n as DiceNotation, { randomFn: createQueueRandom({ sides, rolls: draws }) })
      .rolls[0]
    if (record === undefined) throw new Error('no record')
    return record.steps
  }

  test('the first step is the die as rolled, then one per modifier in order, then arithmetic', () => {
    expect(steps('4d6LH+3', [1, 2, 3, 4])).toEqual([
      {
        kind: 'rolls',
        notation: '4d6',
        description: 'Roll 4 6-sided dice',
        unchanged: [1, 2, 3, 4],
        removed: [],
        added: [],
        pool: [1, 2, 3, 4],
        origins: [null, null, null, null]
      },
      {
        kind: 'rolls',
        modifier: 'drop',
        notation: 'L',
        description: 'Drop the lowest die',
        unchanged: [2, 3, 4],
        removed: [1],
        added: [],
        pool: [2, 3, 4],
        origins: [1, 2, 3]
      },
      {
        kind: 'rolls',
        modifier: 'drop',
        notation: 'H',
        description: 'Drop the highest die',
        unchanged: [2, 3],
        removed: [4],
        added: [],
        pool: [2, 3],
        origins: [0, 1]
      },
      { kind: 'arithmetic', modifier: 'plus', notation: '+3', description: 'Add 3', value: 3 }
    ])
  })

  test('a reroll records its replacements and an explosion its chain', () => {
    const [, reroll, explode] = steps('2d6R{<=2}!{=6}', [1, 4, 6, 3])
    expect(reroll).toMatchObject({ modifier: 'reroll', replacements: [{ from: 1, to: 6 }] })
    expect(explode).toMatchObject({ modifier: 'explode', added: [3] })
    expect(explode?.kind === 'rolls' && explode.explosions?.length).toBe(1)
  })
})

describe('a condition operator written more than once', () => {
  // A list matches what any condition matches (RDN 5.2), so the widest bound stands
  test('keeps its widest bound in the options, the notation and the description', () => {
    for (const [written, widest, words] of [
      ['4d6D{>=3,>=5}', '4d6D{>=3}', 'Drop dice showing 3 or more'],
      ['4d6D{>=5,>=3}', '4d6D{>=3}', 'Drop dice showing 3 or more'],
      ['4d6D{>2,>4}', '4d6D{>2}', 'Drop dice showing more than 2'],
      ['4d6D{<4,<2}', '4d6D{<4}', 'Drop dice showing less than 4'],
      ['4d6D{<=4,<=2}', '4d6D{<=4}', 'Drop dice showing 4 or less']
    ] as const) {
      const result = roll(written, { randomFn: () => 0.5 })
      expect(result.rolls[0]?.steps[1]?.description).toBe(words)
      expect(roll(widest, { randomFn: () => 0.5 }).rolls[0]?.parameters.modifiers).toEqual(
        result.rolls[0]?.parameters.modifiers
      )
      const valid = validateNotation(written)
      expect(valid.valid && valid.notation).toEqual([widest])
    }
  })
})
