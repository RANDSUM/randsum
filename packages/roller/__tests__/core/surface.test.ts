// Corner cases of roller's public functions that the conformance suite does not
// reach: options objects, read-only notation helpers, tokens for display, replay
// sources, limits and traces. Notation semantics are the conformance suite's.
import { describe, expect, test } from 'bun:test'
import { roll } from '../../src/roll'
import { notation, validateNotation } from '../../src/validate'
import { tokenize } from '../../src/tokenize'
import { optionsToDescription, optionsToNotation } from '../../src/core/describe'
import { notationToOptions } from '../../src/core/notation'
import { createQueueRandom, createReplayRandom, createSeededRandom } from '../../src/random'
import { cappedRandom, exceedsLimits } from '../../src/results'
import { traceRoll } from '../../src/trace'
import { ModifierError, NotationParseError, RollError, ValidationError } from '../../src/errors'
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

describe('options objects', () => {
  test.each<[ModifierOptions, string, string[]]>([
    [{ explode: false }, '4d6', []],
    [{ explodeOnce: false }, '4d6', []],
    [{ explodeOnce: { exact: [6] } }, '4d6!o{6}', ['Explode each die once on 6']],
    [{ explodeSequence: [] }, '4d6', []],
    [{ compound: false }, '4d6', []],
    [{ compound: { greaterThan: 4 } }, '4d6!!{>4}', ['Compounding Dice on greater than 4']],
    [{ penetrate: false }, '4d6', []],
    [{ penetrate: { exact: [6] } }, '4d6!p{6}', ['Penetrating Dice on 6']],
    [{ wildDie: false }, '4d6', []],
    [{ unique: false }, '4d6', []],
    [{ unique: { notUnique: [1] } }, '4d6U{1}', ['No Duplicates (except 1)']],
    [{ reroll: { lessThanOrEqual: 2 } }, '4d6R{<=2}', ['Reroll less than or equal to 2']],
    [
      { explode: { greaterThanOrEqual: 5 } },
      '4d6!{>=5}',
      ['Exploding Dice on greater than or equal to 5']
    ]
  ])('%j reads as %s and rolls', (modifiers, written, described) => {
    const options = { quantity: 4, sides: 6, modifiers }
    expect(String(optionsToNotation(options))).toBe(written)
    expect(optionsToDescription(options)).toEqual(['Roll 4 6-sided dice', ...described])
    expect(String(roll(options, seeded()).rolls[0]?.parameters.notation)).toBe(written)
  })

  test('Keep highest and Keep lowest together is a modifier error', () => {
    expect(() =>
      roll({ quantity: 2, sides: 6, modifiers: { keep: { highest: 1, lowest: 1 } } })
    ).toThrow(
      new ModifierError('keep', 'Keep highest and Keep lowest cannot be combined (Section 6.9)')
    )
  })

  test('string faces take no modifiers', () => {
    expect(() =>
      roll({ quantity: 2, sides: ['a', 'b'], modifiers: { drop: { lowest: 1 } } })
    ).toThrow(/string faces takes no modifiers/)
  })

  test('string faces have no total to subtract or combine', () => {
    expect(() => roll({ quantity: 2, sides: ['a', 'b'], arithmetic: 'subtract' })).toThrow(
      ValidationError
    )
    expect(() => roll({ quantity: 2, sides: ['a', 'b'] }, 20)).toThrow(/Cannot combine/)
  })

  test.each<ModifierOptions>([
    { explodeLimit: { limit: -1 } },
    { explodeLimit: { limit: 1.5 } },
    { compound: -1 },
    { penetrate: 0.5 },
    { explodeSequence: [0] },
    { drop: { lowest: -1 } },
    { keep: { highest: 1.5 } },
    { reroll: { exact: [1], max: 0 } }
  ])('%j counts must be whole and in range', modifiers => {
    expect(() => roll({ quantity: 3, sides: 6, modifiers })).toThrow(ModifierError)
  })

  test.each([
    [{ quantity: 1, sides: 0 }, /sides must be greater than 0/],
    [{ quantity: 1, sides: 2.5 }, /sides must be an integer/],
    [{ quantity: 1, sides: 2_000_000 }, /sides 2000000 exceeds maximum/],
    [{ quantity: 1, sides: [] }, /sides array must not be empty/],
    [{ quantity: 0, sides: 6 }, /quantity must be greater than 0/],
    [{ quantity: 1.5, sides: 6 }, /quantity must be an integer/],
    [{ quantity: 20_000, sides: 6 }, /quantity 20000 exceeds maximum/]
  ])('%j is a validation error', (options, message) => {
    expect(() => roll(options)).toThrow(ValidationError)
    expect(() => roll(options)).toThrow(message)
  })

  test('faces that notation cannot hold have no notation', () => {
    expect(() => optionsToNotation({ quantity: 1, sides: ['a,b', 'c'] })).toThrow(
      NotationParseError
    )
    expect(() => optionsToNotation({ quantity: 1, sides: [' a', 'b'] })).toThrow(NotationParseError)
  })
})

describe('read-only notation', () => {
  test('an annotation after a number names the die expression before it, wherever it sits', () => {
    const labels = (n: string): (string | undefined)[] => notationToOptions(n).map(o => o.label)
    expect(labels('1d6+2[a]')).toEqual(['a'])
    expect(labels('(1d6+2[a])')).toEqual(['a'])
    expect(labels('{1d6+2[a],1d8}')).toEqual(['a', undefined])
    expect(labels('-(1d6)+2[a]')).toEqual(['a'])
    expect(labels('1d6+2[a]**2')).toEqual(['a'])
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
    expect(tokenize('d')).toEqual([
      { text: 'd', key: 'unknown', category: 'unknown', start: 0, end: 1, description: '' }
    ])
  })

  test('special dice, Foundry forms and modifiers a pool cannot take are still described', () => {
    expect(view('4dF')).toEqual(['4dF|dF|Fate die: 4dF'])
    expect(view('1d%')).toEqual(['1d%|d%|Percentile die (d100)'])
    expect(view('5d10x10')[1]).toBe('x10|xN|x10')
    expect(view('5d10x10cs>=8')[1]).toBe('x10|!|Exploding Dice on 10')
    expect(view('3d6rr1')[1]).toBe('rr1|R{..}|Reroll 1')
    expect(view('4d6dh')[1]).toBe('dh|H|Drop highest')
    expect(view('1d20ms<15')[1]).toBe('ms<15|ms{<..}|Margin below 15: 15 minus the total')
    expect(view('g6L')[1]).toBe('L|L|Drop lowest')
    expect(view('3d6sa')[1]).toBe('sa|sort|Sort ascending')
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
  test('createQueueRandom draws its arrays in order, then runs out', () => {
    const random = createQueueRandom({
      sides: 6,
      rolls: [1],
      rerollRolls: [2],
      explodeRolls: [3],
      compoundRolls: [4],
      penetrateRolls: [5],
      sequenceRolls: [6]
    })
    expect([1, 2, 3, 4, 5, 6].map(() => Math.floor(random() * 6) + 1)).toEqual([1, 2, 3, 4, 5, 6])
    expect(() => random()).toThrow(/queue exhausted after 6/)
  })

  test('createReplayRandom refuses what it cannot replay', () => {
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

describe('traceRoll on real rolls', () => {
  const trace = (n: string, draws: number[], sides = 6): ReturnType<typeof traceRoll> => {
    const record = roll(n as DiceNotation, { randomFn: createQueueRandom({ sides, rolls: draws }) })
      .rolls[0]
    if (record === undefined) throw new Error('no record')
    return traceRoll(record)
  }

  test('Keep Middle shows both drops', () => {
    const labels = trace('5d6KM', [1, 2, 3, 4, 5]).map(s => (s.kind === 'rolls' ? s.label : s.kind))
    expect(labels).toContain('Drop Lowest 1')
    expect(labels).toContain('Drop Highest 1')
  })

  test('a reroll records its replacements and an explosion its chain', () => {
    const steps = trace('2d6R{<=2}!{=6}', [1, 4, 6, 3])
    const reroll = steps.find(s => s.kind === 'rolls' && s.label.startsWith('Reroll'))
    expect(reroll).toMatchObject({ label: 'Reroll At most 2', replacements: [{ from: 1, to: 6 }] })
    const explode = steps.find(s => s.kind === 'rolls' && s.label.startsWith('Explode'))
    expect(explode).toMatchObject({ label: 'Explode Exactly 6' })
    expect(explode?.kind === 'rolls' && explode.explosions?.length).toBe(1)
  })

  test('arithmetic and a comparison of each kind have labels', () => {
    const steps = trace('4d6C{>5,<2}+3', [1, 2, 6, 4])
    const labels = steps.flatMap(s =>
      s.kind === 'rolls' || s.kind === 'arithmetic' ? [s.label] : []
    )
    expect(labels).toContain('Cap Greater than 5, Less than 2')
    expect(labels).toContain('Add')
    const atLeast = trace('2d6R{>=6}', [6, 1, 2])
    expect(atLeast.some(s => s.kind === 'rolls' && s.label === 'Reroll At least 6')).toBe(true)
  })
})
