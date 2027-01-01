/**
 * Tests for the Descriptions profile (spec Section 10.9.2, Table 10.3) and the
 * vector fields that carry it (11.3), through roller's conformance adapter: the
 * sentence each step of a roll record gives. Each title cites the claim ids it
 * checks; ../coverage.test.ts reads the citations.
 */
import { describe, expect, test } from 'bun:test'
import type { ConformanceFile, RecordNode, RollRecordJson } from '@randsum/notation-spec'
import { hasDescriptions, judge, requestFor, runConformance } from '@randsum/notation-spec'
import file from '@randsum/notation-spec/vectors/v1.0.0.json'
import { roll } from '../../../src'
import { evaluate } from '../adapter/evaluate'
import { specText } from '../claims/registry'

const FILE = file as ConformanceFile
const SPEC = specText('v1.0.0', 'conformance')

function recordOf(notation: string, rolls: readonly number[]): RollRecordJson {
  const response = evaluate({ id: 1, notation, seedRolls: rolls })
  if (response.record === undefined) throw new Error(`no record for ${notation}: ${response.error}`)
  return response.record
}

/** Every step's description: each die expression's steps, then each pool group's. */
function descriptionsOf(record: RollRecordJson): readonly (string | undefined)[] {
  const groups = (node: RecordNode): readonly (string | undefined)[] => {
    switch (node.kind) {
      case 'group':
        return [...node.steps.map(s => s.description), ...node.members.flatMap(groups)]
      case 'negate':
      case 'parenthesis':
      case 'multiplyTotal':
        return groups(node.operand)
      case 'operation':
        return [...groups(node.left), ...groups(node.right)]
      default:
        return []
    }
  }
  return [
    ...record.pools.flatMap(pool => pool.steps.map(s => s.description)),
    ...groups(record.expression)
  ]
}

/** The descriptions of `notation` with its dice showing `rolls`. */
const says = (notation: string, rolls: readonly number[]): readonly (string | undefined)[] =>
  descriptionsOf(recordOf(notation, rolls))

/** The description of the step after the first. */
const step = (notation: string, rolls: readonly number[]): string | undefined =>
  says(notation, rolls)[1]

describe('10.9 Conformance profiles', () => {
  test('[C3#6] [C3.2#2] profiles are named in order, the last joined with and, and Descriptions claims Records too', async () => {
    expect(SPEC).toContain(
      'Profiles are named in the order this section lists them, the last joined with `and` and any others with `, `: `with Records, Descriptions and Seeded`, or `with Records and Foundry spellings`.'
    )
    const report = await runConformance(FILE, evaluate, { descriptions: true })
    expect(report.records?.passed).toBe(true)
    expect(report.descriptions?.passed).toBe(true)
    expect(report.descriptions?.level).toBe(4)
  })
})

describe('10.9.2 Descriptions', () => {
  test('[C3.2#1] [C3.2#3] [C3.2#49] each step, a group step included, has one English sentence', () => {
    expect(says('4d6R{<3}L', [1, 5, 4, 4, 4])).toEqual([
      'Roll 4 6-sided dice',
      'Reroll dice showing less than 3',
      'Drop the lowest die'
    ])
    expect(says('{4d6,3d8}K', [1, 2, 3, 4, 8, 8, 8])).toContain('Keep the highest member')
    // roll() gives the same sentences on its own steps
    const steps = roll('4d6R{<3}L', { randomFn: () => 0.5 }).rolls[0]?.steps ?? []
    expect(steps.map(s => s.description)).toEqual([
      'Roll 4 6-sided dice',
      'Reroll dice showing less than 3',
      'Drop the lowest die'
    ])
  })

  test('[C3.2#4] in its own interface roller gives the same sentence', () => {
    const result = roll('4d6L', { randomFn: () => 0.5 })
    expect(result.rolls[0]?.steps.map(s => s.description)).toEqual([
      'Roll 4 6-sided dice',
      'Drop the lowest die'
    ])
  })

  test('[C3.2#5] a description begins with a capital and has no final full stop', () => {
    const all = FILE.vectors.flatMap(v =>
      v.expectedRecord ? descriptionsOf(v.expectedRecord) : []
    )
    expect(all.length).toBeGreaterThan(100)
    for (const d of all) {
      expect(d).toMatch(/^[A-Z]/)
      expect(d).not.toMatch(/\.$/)
    }
  })

  test('[C3.2#6] [C3.2#20] numbers in digits, a negative one with -', () => {
    expect(says('1dF.2', [-2])).toEqual(['Roll 1 Fate die from -2 to 2'])
  })

  test('[C3.2#7] die, coin, time and member take a plural after any count but 1', () => {
    expect(says('1d6', [3])).toEqual(['Roll 1 6-sided die'])
    expect(step('4d6R{<3}1', [1, 5, 4, 4, 4])).toBe(
      'Reroll dice showing less than 3, at most 1 die'
    )
    expect(says('3dc', [1, 0, 1])).toEqual(['Flip 3 coins'])
    expect(step('3d6!!2', [6, 6, 2, 3, 4])).toBe(
      'Compound dice showing their maximum, at most 2 times each'
    )
    expect(step('3d6!!1', [6, 2, 3, 4])).toBe(
      'Compound dice showing their maximum, at most 1 time each'
    )
    expect(says('{1d6,1d8,1d10}K2', [1, 2, 3])).toContain('Keep the highest 2 members')
  })

  test('[C3.2#8] [C3.2#11] an or list, and an and list', () => {
    expect(step('4d6R{1,2,>5}', [3, 4, 3, 4])).toBe('Reroll dice showing 1 or 2, or more than 5')
    expect(step('4d6V{1=6,3=5}', [1, 3, 4, 2])).toBe(
      'Replace dice showing 1 with 6 and dice showing 3 with 5'
    )
    expect(step('4d6U{1,2}', [1, 1, 2, 2])).toBe('Reroll repeated values except 1 and 2')
    expect(step('1d6!s{8,10,12}', [6, 8, 3])).toBe(
      'Explode dice showing their maximum through d8, d10 and d12'
    )
  })

  test('[C3.2#9] [C3.2#10] [C3.2#14] a condition list reads in a fixed order, whatever its written order', () => {
    expect(step('4d6R{<=2,>=6,=4,<3,>5}', [3, 3, 3, 3])).toBe(
      'Reroll dice showing 4, 6 or more, more than 5, 2 or less, or less than 3'
    )
    expect(step('4d6R{=1}', [1, 5, 4, 4, 4])).toBe('Reroll dice showing 1')
    expect(step('2d6!{>=5,1}', [2, 3])).toBe('Explode dice showing 1, or 5 or more')
  })

  test('[C3.2#15] an alternative spelling reads as the RDN form it stands for', () => {
    expect(says('4d6kh3', [1, 2, 3, 4])).toEqual(says('4d6K3', [1, 2, 3, 4]))
    expect(says('4d6dl1', [1, 2, 3, 4])).toEqual(says('4d6L', [1, 2, 3, 4]))
    expect(step('3d6!', [6, 2, 3, 4])).toBe('Explode dice showing their maximum')
  })

  test('[C3.2#17] [C3.2#18] [C3.2#19] [C3.2#21] [C3.2#22]  [C3.2#23] the first step names the dice', () => {
    expect(says('4d6', [1, 2, 3, 4])).toEqual(['Roll 4 6-sided dice'])
    expect(says('d%', [42])).toEqual(['Roll 1 100-sided die'])
    expect(says('2d{1,3,5}', [1, 3])).toEqual(['Roll 2 dice with faces 1, 3, 5'])
    expect(says('2dF', [-1, 1])).toEqual(['Roll 2 Fate dice'])
    expect(says('2dF.1', [-1, 1])).toEqual(['Roll 2 Fate dice'])
    expect(says('3z6', [0, 5, 2])).toEqual(['Roll 3 6-sided dice from 0 to 5'])
    expect(says('3dc', [1, 0, 1])).toEqual(['Flip 3 coins'])
    // A draw die can't be replayed, so its record comes from roller itself
    const drawn = roll('3DD6').rolls[0]?.steps[0]?.description
    expect(drawn).toBe('Draw 3 values from 1 to 6 without replacement')
  })

  test('[C3.2#12] [C3.2#13] an operator written more than once reads its widest bound', () => {
    expect(step('4d6D{>4,>2}', [1, 5, 3, 6])).toBe('Drop dice showing more than 2')
    expect(step('4d6D{>2,>4}', [1, 5, 3, 6])).toBe('Drop dice showing more than 2')
    expect(step('4d6D{>=3,>=5}', [1, 5, 3, 6])).toBe('Drop dice showing 3 or more')
    expect(step('4d6D{<2,<4}', [1, 5, 3, 6])).toBe('Drop dice showing less than 4')
    expect(step('4d6D{<=2,<=4}', [1, 5, 3, 6])).toBe('Drop dice showing 4 or less')
    expect(step('4d6D{<=4,<=2}', [1, 5, 3, 6])).toBe('Drop dice showing 4 or less')
  })

  test('[C3.2#24] Cap: upper bounds, then lower', () => {
    expect(step('4d6C{>5,>3}', [6, 1, 3, 2])).toBe('Cap dice at 3')
    expect(step('4d6C{>5,<2}', [6, 1, 3, 2])).toBe('Cap dice at 5 and raise dice to at least 2')
    expect(step('4d6C{=5}', [6, 1, 3, 2])).toBe('Cap dice at 5')
    expect(step('4d6C{<3}', [6, 1, 3, 2])).toBe('Raise dice to at least 3')
  })

  test('[C3.2#25] Replace', () => {
    expect(step('4d6V{>4=6}', [5, 3, 4, 2])).toBe('Replace dice showing more than 4 with 6')
  })

  test('[C3.2#26] [C3.2#27] [C3.2#28] Reroll, Reroll Once and Unique', () => {
    expect(step('4d6R{<3}', [1, 5, 4, 4, 4])).toBe('Reroll dice showing less than 3')
    expect(step('4d6ro{1}', [1, 5, 4, 4, 4])).toBe('Reroll each die showing 1 once')
    expect(step('4d6U', [1, 5, 4, 3])).toBe('Reroll repeated values')
  })

  test('[C3.2#29] [C3.2#30] [C3.2#31] [C3.2#32] [C3.2#33] the explosions', () => {
    expect(step('3d6!{5,6}', [5, 2, 3, 4])).toBe('Explode dice showing 5 or 6')
    expect(step('3d6!o', [6, 2, 3, 6])).toBe('Explode each die showing its maximum once')
    expect(step('3d6!2', [6, 6, 3, 6, 1])).toBe(
      'Explode dice showing their maximum, at most 2 new dice'
    )
    expect(step('3d6!!', [6, 2, 3, 4])).toBe('Compound dice showing their maximum')
    expect(step('3d6!p', [6, 2, 3, 4])).toBe('Penetrate dice showing their maximum')
    expect(step('1d6!i', [6, 3])).toBe(
      'Explode dice showing their maximum through d8, d10, d12, d20 and d100'
    )
    expect(step('1d8!r', [1, 3])).toBe('Explode dice showing their maximum through d6 and d4')
  })

  test('[C3.2#5] [C3.2#33] an Explode Sequence with no sizes left still reads as a sentence', () => {
    expect(step('1d4!r', [4])).toBe('Explode dice showing their maximum through no other size')
    expect(step('1d100!i', [100])).toBe('Explode dice showing their maximum through no other size')
  })

  test('[C3.2#34] [C3.2#35] [C3.2#36] [C3.2#37] Drop, Keep and Keep Middle', () => {
    const d = [1, 2, 3, 4]
    expect(step('4d6L', d)).toBe('Drop the lowest die')
    expect(step('4d6L2', d)).toBe('Drop the lowest 2 dice')
    expect(step('4d6H', d)).toBe('Drop the highest die')
    expect(step('4d6H2', d)).toBe('Drop the highest 2 dice')
    expect(step('4d6D{>4}', [1, 5, 3, 6])).toBe('Drop dice showing more than 4')
    expect(step('4d6K', d)).toBe('Keep the highest die')
    expect(step('4d6K3', d)).toBe('Keep the highest 3 dice')
    expect(step('4d6KL', d)).toBe('Keep the lowest die')
    expect(step('4d6KL2', d)).toBe('Keep the lowest 2 dice')
    expect(step('5d6KM', [1, 2, 3, 4, 5])).toBe('Drop the lowest die and the highest die')
    expect(step('6d6KM2', [1, 2, 3, 4, 5, 6])).toBe('Drop the lowest 2 dice and the highest 2 dice')
  })

  test('[C3.2#38] Wild Die', () => {
    expect(step('5d6W', [1, 2, 3, 4, 5])).toBe('Make the last die wild')
  })

  test('[C3.2#39] [C3.2#41] [C3.2#50] Count and its aliases, and deduction', () => {
    const d = [8, 2, 7, 1, 9]
    expect(step('5d10#{>7}', d)).toBe('Count dice showing more than 7')
    expect(step('5d10S{7}', d)).toBe('Count dice showing 7 or more')
    expect(step('5d10F{3}', d)).toBe('Count dice showing 3 or less')
    expect(step('5d10S{7,2}', d)).toBe('Count dice showing 7 or more, less dice showing 2 or less')
  })

  test('[C3.2#42] [C3.2#43] [C3.2#44] [C3.2#45] [C3.2#46] the other total steps, and Sort', () => {
    expect(step('3d6sf{<3}', [1, 2, 6])).toBe('Subtract dice showing less than 3 from the total')
    expect(step('3d6df{1}', [1, 2, 6])).toBe('Count each die showing 1 as -1')
    expect(step('1d20ms{15}', [17])).toBe('Subtract 15 from the total')
    expect(step('1d20ms{<15}', [12])).toBe('Subtract the total from 15')
    expect(step('4d6sa', [3, 1, 2, 6])).toBe('Sort the dice from lowest to highest')
    expect(step('4d6sd', [3, 1, 2, 6])).toBe('Sort the dice from highest to lowest')
  })

  test('[C3.2#47] [C3.2#48] a pool group reads member for die, and starts with Total each member', () => {
    const group = says('{4d6,3d8}K', [1, 2, 3, 4, 8, 8, 8])
    expect(group.slice(-2)).toEqual(['Total each member', 'Keep the highest member'])
    expect(says('{2d6,2d6}D', [1, 2, 3, 4]).slice(-2)).toEqual([
      'Total each member',
      'Drop the lowest member'
    ])
  })

  test('[C3.2#16] Table 10.3 is in the spec', () => {
    expect(SPEC).toContain('**Table C2: Step descriptions**')
  })
})

describe('11.3 Conformance vectors', () => {
  test('[C4#19] [C4#35] each step of an expected record has a description, and roller gives it', () => {
    const withRecords = FILE.vectors.filter(v => v.expectedRecord !== undefined)
    expect(withRecords.every(v => v.expectedRecord && hasDescriptions(v.expectedRecord))).toBe(true)
    for (const vector of withRecords) {
      const outcome = judge(vector, evaluate(requestFor(vector)), { descriptions: true })
      expect(outcome.description).toEqual({ passed: true })
    }
  })
})

describe('C3.2 Count with weights', () => {
  test('[C3.2#40] the conditions without weights, then each weight above 1 in ascending order', () => {
    expect(step('6d10#{>=7,10*2}', [10, 8, 3, 7, 10, 1])).toBe(
      'Count dice showing 10, or 7 or more, dice showing 10 counting 2 each'
    )
    expect(step('6d10#{>=7,10*3,1*2}', [10, 8, 3, 7, 10, 1])).toBe(
      'Count dice showing 10 or 1, or 7 or more, dice showing 1 counting 2 each, dice showing 10 counting 3 each'
    )
  })
})
