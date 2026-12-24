import { describe, expect, test } from 'bun:test'
import { NOTATION_DOCS } from '../../src/docs'
import { parseNotation } from '../../src/notation/lexer/parse'
import { notationToOptions } from '../../src/notation/parse/notationToOptions'
import { tokenize } from '../../src/notation/tokenize'
import { validateNotation } from '../../src/notation/validateNotation'
import { roll } from '../../src/roll'
import { createQueueRandom } from '../../test-utils/src/queueRandom'

/**
 * Foundry VTT spellings (RDN Section 8.9). Each one reads as the RDN modifier
 * it means in Foundry, and renders back as that RDN form.
 */
const SPELLINGS: readonly (readonly [string, string])[] = [
  ['2d20kh', '2d20K'],
  ['2d20kh1', '2d20K'],
  ['4d6kh3', '4d6K3'],
  ['4d6d', '4d6L'],
  ['4d10d2', '4d10L2'],
  ['4d6dl1', '4d6L'],
  ['3d6dh', '3d6H'],
  ['3d6dh2', '3d6H2'],
  ['1d10r', '1d10ro{1}'],
  ['1d10r1', '1d10ro{1}'],
  ['1d20r<3', '1d20ro{<3}'],
  ['1d20rr<3', '1d20R{<3}'],
  ['1d20rr', '1d20R{1}'],
  ['5d10x', '5d10!'],
  ['5d10x>=9', '5d10!{>=9}'],
  ['5d10x10cs>=8', '5d10!{10}#{>=8}'],
  ['4d10min2', '4d10C{<2}'],
  ['4d10max8', '4d10C{>8}'],
  ['4d10min3max8', '4d10C{<3,>8}'],
  ['4d10max8min3', '4d10C{<3,>8}'],
  ['4d10dl1min3max8+2', '4d10LC{<3,>8}+2'],
  ['10d20cs>10', '10d20#{>10}'],
  ['10d6cs', '10d6#{=6}'],
  ['10d6cs5', '10d6#{5}'],
  ['6d10cf<3', '6d10#{<3}'],
  ['6d10cf', '6d10#{=1}'],
  ['4d6cs6df1', '4d6S{6,1}'],
  ['10d10cs>=8df<=2', '10d10S{8,2}'],
  ['3d6ms10', '3d6-10'],
  ['3d6ms>=10', '3d6-10'],
  ['3d6even', '3d6#{2,4,6}'],
  ['3d6odd', '3d6#{1,3,5}'],
  ['5d10r<8x>=10cs>=8', '5d10ro{<8}!{>=10}#{>=8}'],
  ['6d10xo', '6d10!o'],
  ['6d10xo>8', '6d10!o{>8}'],
  ['6d10x5=10', '6d10!5{=10}'],
  ['3d6sf<3', '3d6sf{<3}'],
  ['3d6sf', '3d6sf{=1}'],
  ['3d6ms<10', '3d6ms{<10}'],
  ['4d6df1', '4d6df{=1}'],
  ['4d6df', '4d6df{=1}']
]

describe('Foundry spellings read as their RDN modifier', () => {
  test.each(SPELLINGS)('%s is %s', (foundry, rdn) => {
    const result = validateNotation(foundry)
    expect(result.valid).toBe(true)
    expect(notationToOptions(foundry)).toEqual(notationToOptions(rdn))
  })

  test('case does not matter, as in all RDN', () => {
    expect(notationToOptions('4D6KH3')).toEqual(notationToOptions('4d6K3'))
    expect(notationToOptions('1D20RR<3')).toEqual(notationToOptions('1d20R{<3}'))
  })

  test('each pool reads its own defaults', () => {
    expect(notationToOptions('2d6cs+3d8cs')).toEqual(notationToOptions('2d6#{=6}+3d8#{=8}'))
  })
})

describe('keep highest', () => {
  test('2d20kh1 keeps the higher die (advantage)', () => {
    const result = roll('2d20kh1', { randomFn: createQueueRandom({ sides: 20, rolls: [4, 17] }) })
    expect(result.total).toBe(17)
  })

  test('KH joins K, not drop highest', () => {
    expect(parseNotation('4d6KHH').valid).toBe(true)
    expect(notationToOptions('4d6KHH')[0]?.modifiers).toEqual({
      keep: { highest: 1 },
      drop: { highest: 1 }
    })
    expect(parseNotation('4d6kh2kl').valid).toBe(false)
    expect(parseNotation('4d6kh2k2').valid).toBe(false)
    expect(parseNotation('4d6kh0').valid).toBe(false)
  })
})

describe('rolls match Foundry', () => {
  test('4d6dh drops the highest', () => {
    const result = roll('4d6dh', { randomFn: createQueueRandom({ sides: 6, rolls: [2, 6, 3, 5] }) })
    expect(result.total).toBe(10)
  })

  test('4d6cs6df1 counts sixes less ones', () => {
    const result = roll('4d6cs6df1', {
      randomFn: createQueueRandom({ sides: 6, rolls: [6, 6, 1, 3] })
    })
    expect(result.total).toBe(1)
  })

  test('4d10min3 raises low dice', () => {
    const result = roll('4d10min3', {
      randomFn: createQueueRandom({ sides: 10, rolls: [1, 2, 7, 10] })
    })
    expect(result.total).toBe(23)
  })
})

describe('x and the repeat', () => {
  test('a trailing xN is still the RDN repeat', () => {
    expect(notationToOptions('4d6Lx6')).toHaveLength(6)
    expect(notationToOptions('5d10x10')).toHaveLength(10)
  })

  test('xN with more after it explodes on N', () => {
    expect(notationToOptions('5d10x10L')).toEqual(notationToOptions('5d10!{=10}L'))
  })
})

describe('Foundry forms RDN lacks are rejected where they stand', () => {
  test.each([
    ['10d10cs=8df1', 5, 'only as'],
    ['4dFr', 3, 'needs a target'],
    ['4dFcs', 3, 'needs a target'],
    ['4dFeven', 3, 'numbered die'],
    ['4dFcf', 3, 'needs a target'],
    ['4d10min2max5max8', 8, 'appears twice'],
    ['4d10cs>=8df1df2', 9, 'appears twice'],
    ['4dFcs>0df', 3, 'only as'],
    ['1d4294967296even', 12, 'at most 100 sides'],
    ['1d50000000even', 10, 'at most 100 sides'],
    ['4d6max3!min2', 7, 'cannot come between them'],
    ['1d6x10+1', 3, 'cannot roll'],
    ['4d6x7L', 3, 'cannot roll'],
    ['4d6min2R{1}max5', 7, 'cannot come between them']
  ])('%s', (notation, position, message) => {
    const parsed = parseNotation(notation)
    expect(parsed.valid).toBe(false)
    expect(parsed.error?.position).toBe(position)
    expect(parsed.error?.message).toContain(message)
  })

  test('rewritten forms keep RDN rules: one count per pool, no max-face explode on dF', () => {
    expect(parseNotation('2d6cs6cf1').valid).toBe(false)
    expect(parseNotation('4dFx').valid).toBe(false)
    expect(parseNotation('4dFx>0').valid).toBe(true)
  })
})

describe('tokenize shows Foundry text with the RDN key', () => {
  test('each token keeps its text and has a documented key', () => {
    const tokens = tokenize('5d10r<8x>=10cs>=8dh')
    expect(tokens.map(t => t.text)).toEqual(['5d10', 'r<8', 'x>=10', 'cs>=8', 'dh'])
    expect(tokens.map(t => t.key)).toEqual(['xDN', 'ro{..}', '!', '#{..}', 'H'])
    for (const token of tokens) expect(NOTATION_DOCS[token.key]).toBeDefined()
  })

  test('a token reads its target from its own die', () => {
    expect(tokenize('5d20cs')[1]?.description).toBe('Count dice equal to 20')
  })

  test('an xN with more after it is keyed and described as an explosion', () => {
    const x = tokenize('5d10x10cs>=8')[1]
    expect(x?.key).toBe('!')
    expect(x?.description).toBe('Exploding Dice on 10')
    expect(tokenize('4d6Lx6')[2]?.key).toBe('xN')
  })

  test('a Foundry token is described as its RDN modifier', () => {
    expect(tokenize('4d6kh3')[1]?.description).toBe('Keep highest 3')
    expect(tokenize('1d20rr<3')[1]?.description).toBe('Reroll less than 3')
  })
})
