/**
 * Tests for the spec's claims about conformance (Section 10) and the vectors
 * (Section 11.3), checked against @randsum/notation-spec's published vectors,
 * runner and schema with roller's own adapter. Each title cites the claim ids it
 * checks; ../coverage.test.ts reads the citations.
 */
import { describe, expect, test } from 'bun:test'
import type { ConformanceFile, ConformanceVector } from '@randsum/notation-spec'
import {
  LEVELS,
  badgeMarkdown,
  judge,
  levelsOf,
  requestFor,
  runConformance,
  summarize
} from '@randsum/notation-spec'
import schema from '@randsum/notation-spec/schema/conformance.schema.json'
import file from '@randsum/notation-spec/vectors/v1.0.0.json'
import { evaluate } from '../adapter/evaluate'
import { specText } from '../claims/registry'

const FILE = file as ConformanceFile
const SPEC = specText('v1.0.0')
const CONFORMANCE = specText('v1.0.0', 'conformance')
const GUIDE = specText('v1.0.0', 'guide')
const vector = (id: number): ConformanceVector => {
  const found = FILE.vectors.find(v => v.id === id)
  if (found === undefined) throw new Error(`no vector ${id}`)
  return found
}

/** Table 11.1: a feature, the notation that exercises it, its sections and its level. */
const FEATURES: readonly (readonly [string, RegExp, readonly string[], number])[] = [
  ['[11.1#4] Standard dice', /^\d*d\d+$/i, ['6.1'], 1],
  ['[11.1#5] Additional die expressions', /\dd\d+[+-]\d*d\d+/i, ['5.3'], 1],
  ['[11.1#6] Plus', /d\d+\+\d+$/i, ['5.3'], 1],
  ['[11.1#7] Minus', /d\d+-\d+$/i, ['5.3'], 1],
  ['[11.1#8] Multiply', /\*/, ['5.3'], 1],
  ['[11.1#9] Arithmetic precedence, numbers first', /^[^(]*\+\d\*|^\d+\*/, ['5.3'], 1],
  ['[11.1#10] Drop lowest / highest', /d\d+[LH]\d*$/i, ['8.6.1'], 1],
  ['[11.1#11] Keep highest / lowest', /K|kl|kh/i, ['8.6.2'], 1],
  ['[11.1#12] Case insensitivity, whitespace', /./, ['4.2', '4.3'], 1],
  ['[11.1#13] Rejecting invalid notation', /./, ['10.4'], 1],
  ['[11.1#14] Reserved characters and names', /./, ['4.5'], 1],
  ['[11.1#15] Condition expressions', /\{/, ['7.2'], 2],
  ['[11.1#16] Conditional drop', /D\{/, ['8.6.1'], 2],
  ['[11.1#17] Reroll', /R\{/, ['8.5.1'], 2],
  ['[11.1#18] Reroll Once', /ro\{/, ['8.5.2'], 2],
  ['[11.1#19] Explode', /!$/, ['8.7.1'], 2],
  ['[11.1#20] Conditional explode', /!\{/, ['8.7.1'], 2],
  ['[11.1#21] Count', /#\{/, ['8.8.1'], 2],
  ['[11.1#22] Count Successes', /S\{/, ['8.8.2'], 2],
  ['[11.1#23] Count Failures', /F\{/, ['8.8.3'], 2],
  ['[11.1#24] Parentheses', /\(/, ['5.3'], 2],
  ['[11.1#25] Cap', /C\{/, ['8.4.1'], 3],
  ['[11.1#26] Replace', /V\{/, ['8.4.2'], 3],
  ['[11.1#27] Compound', /!!\d*$/, ['8.7.4'], 3],
  ['[11.1#28] Penetrate', /!p\d*$/, ['8.7.5'], 3],
  ['[11.1#29] Unique', /U/, ['8.5.3'], 3],
  ['[11.1#30] Integer Divide', /\/\//, ['5.3'], 3],
  ['[11.1#31] Modulo', /%\d/, ['5.3'], 3],
  ['[11.1#32] Rounding functions', /^(?:floor|ceil|round|abs)\(/i, ['5.4'], 3],
  ['[11.1#33] Pool groups', /^\{/, ['5.5'], 3],
  ['[11.1#34] Sort', /s[ad]$/, ['8.10'], 3],
  ['[11.1#35] Annotations', /\[/, ['5.6'], 3],
  ['[11.1#36] Custom Faces dice', /d\{/, ['6.2'], 3],
  ['[11.1#37] Percentile dice', /d%/, ['6.4'], 3],
  ['[11.1#38] Fate and Extended Fudge dice', /dF/, ['6.5'], 3],
  ['[11.1#39] Zero-Bias dice', /^z/, ['6.6'], 4],
  ['[11.1#40] Draw dice', /DD/, ['6.3'], 4],
  ['[11.1#41] Keep Middle', /KM/i, ['8.6.3'], 4],
  ['[11.1#42] Explode Sequence', /!s\{/, ['8.7.6'], 4],
  ['[11.1#43] Inflation', /!i/, ['8.7.7'], 4],
  ['[11.1#44] Reduction', /!r/, ['8.7.8'], 4],
  ['[11.1#45] Wild Die', /W/, ['8.7.9'], 4],
  ['[11.1#46] Conditional compound / penetrate', /!(!|p)\{/, ['8.7.4', '8.7.5'], 4],
  ['[11.1#47] Weighted count', /\*\d+[,}]/, ['8.8.1'], 4],
  ['[11.1#48] Margin of Success', /ms\{/, ['8.9.1'], 4],
  ['[11.1#49] Repeat', /x\d+$/, ['5.7'], 4],
  ['[11.1#50] Explode Once', /!o/i, ['8.7.2'], 4],
  ['[11.1#51] Explode Limit', /!\d/, ['8.7.3'], 4],
  ['[11.1#52] Subtract Failures', /sf\{/i, ['8.8.4'], 4],
  ['[11.1#53] Deduct Failures', /df\{/i, ['8.8.5'], 4],
  ['[11.1#54] Margin Below', /ms\{</i, ['8.9.2'], 4],
  ['[11.1#55] Coins', /dc/i, ['6.7'], 4]
]

describe('10 Conformance levels', () => {
  test('[11#1] [11.1#3] [11#5] four levels: Core, VTT Baseline, Extended, Full', () => {
    expect(LEVELS.map(l => l.name)).toEqual(['Core', 'VTT Baseline', 'Extended', 'Full'])
    expect(SPEC).toContain('**Table 11.1: Feature levels**')
    expect(SPEC).toContain('are defined in [RDN-CONFORMANCE]')
  })

  test('[11#2] each level is a strict superset of the one before', () => {
    const { level1_core, level2_vtt, level3_extended, level4_full } = FILE.conformanceLevels
    const chain = [level1_core, level2_vtt, level3_extended, level4_full]
    chain.slice(1).forEach((ids, i) => {
      const lower = chain[i] ?? []
      expect(lower.every(id => ids.includes(id))).toBe(true)
      expect(ids.length).toBeGreaterThan(lower.length)
    })
  })

  test('[11#3] [11#4] the survey names the seven platforms of Section 15.2; Table 10.1 alone defines the levels', () => {
    const platforms = [
      'ROLL20',
      'FOUNDRYVTT',
      'AVRAE',
      'RPGDICEROLLER',
      'SOPHIESDICE',
      'GNOLL',
      'DICEMAIDEN'
    ]
    platforms.forEach(p => expect(SPEC).toContain(`**[${p}]**`))
    expect(levelsOf(FILE.vectors)).toEqual(FILE.conformanceLevels)
  })

  test('[11.1#1] [11.1#2] Table 10.1 assigns each feature exactly one level', () => {
    const names = FEATURES.map(([name]) => name)
    expect(new Set(names).size).toBe(names.length)
    FEATURES.forEach(([, , , level]) => expect([1, 2, 3, 4]).toContain(level))
  })

  test.each(FEATURES)(
    '%s: its vectors require the level the table gives',
    (_, pattern, sections, level) => {
      const exercising = FILE.vectors.filter(
        v => sections.includes(v.section) && pattern.test(v.notation)
      )
      expect(exercising.length).toBeGreaterThan(0)
      // A result vector of the feature is required no lower than the feature's level,
      // and at least one sits at exactly that level.
      const resultLevels = exercising.filter(v => !v.expectedError).map(v => v.conformanceLevel)
      const levels =
        resultLevels.length > 0 ? resultLevels : exercising.map(v => v.conformanceLevel)
      expect(Math.min(...levels)).toBe(level)
    }
  )
})

describe('10.6 Claiming conformance', () => {
  test('[C2#1] a level needs every vector of it and of every lower level, error vectors included', async () => {
    const report = await runConformance(FILE, request =>
      request.id === 28 ? { pool: [1], total: 1 } : evaluate(request)
    )
    expect(report.highestLevel).toBe(0)
  })

  test('[C2#2] [C2#3] a claim names the version and the level', () => {
    expect(CONFORMANCE).toContain('RDN 1.0.0 Level 2 (VTT Baseline) conformant')
    expect(badgeMarkdown(FILE.specVersion, 2)).toContain('1.0.0')
  })

  test('[C2#8] [C2#9] [C2#10] [C2#12] partial conformance names the features fully supported, and no level', async () => {
    expect(CONFORMANCE).toContain('RDN 1.0.0 partially conformant: Plus, Minus, Multiply, Modulo')
    // Everything but Keep: Level 1 fails, so the summary states what holds instead.
    const partialRun = await runConformance(FILE, request =>
      /k/i.test(request.notation) ? { error: 'not supported' } : evaluate(request)
    )
    const partial = summarize(FILE, partialRun, undefined, undefined, 4)
    expect(partial.partial).toMatch(/^RDN 1\.0\.0 partially conformant: .*Plus/)
    expect(partial.partial).not.toContain('Level')
    expect(partial.partial).not.toContain('Keep')
    expect(partial.features.find(f => f.feature === 'Keep')?.supported).toBe(false)
    const full = summarize(FILE, await runConformance(FILE, evaluate), undefined, undefined, 4)
    expect(full.partial).toBeUndefined()
  })

  test('[C2#4] [C2#5] [C2#6] features beyond a level do not lift the claim, and must behave', async () => {
    // Reject one Level 3 vector: the roller then claims Level 2 though it supports Level 3 features.
    const level3 = FILE.conformanceLevels.level3_extended.find(
      id => !FILE.conformanceLevels.level2_vtt.includes(id)
    )
    const rejected = await runConformance(FILE, request =>
      request.id === level3 ? { error: 'not supported' } : evaluate(request)
    )
    expect(rejected.highestLevel).toBe(3 - 1)
    // A wrong result above the level fails the claim at every level (Section 10.6)
    const wrong = await runConformance(FILE, request =>
      request.id === level3 ? { pool: [0], total: 0 } : evaluate(request)
    )
    expect(wrong.highestLevel).toBe(0)
  })

  test(' [1.4#1] the vectors file, the spec and the badges name one version', () => {
    expect(FILE.specVersion).toBe('1.0.0')
    expect(SPEC).toMatch(/^---\n[\s\S]*?version: 1\.0\.0\n/)
    expect(CONFORMANCE).toMatch(/^---\n[\s\S]*?version: 1\.0\.0\n/)
    expect(CONFORMANCE).toContain('## Appendix CA: Conformance Badges')
    expect(CONFORMANCE).toContain('https://notation.randsum.dev/badges/v1.0.0/level-2.svg')
  })
})

describe('11.3 Conformance vectors', () => {
  test(' [conformance-status#2] [15.2#7][C9#1] the vectors are a JSON file whose $id is the served address', () => {
    expect(FILE.$id).toBe('https://notation.randsum.dev/conformance/v1.0.0.json')
  })

  test("the Implementer's Guide's example vectors are vectors of the file", () => {
    const examples = GUIDE.slice(
      GUIDE.indexOf('## 7. Example Vectors'),
      GUIDE.indexOf('## References')
    )
    const notations = [...examples.matchAll(/^\| `([^`]+)` \|/gm)].map(m => m[1])
    expect(notations.length).toBeGreaterThan(10)
    notations.forEach(n =>
      expect(
        FILE.vectors.some(v => v.notation === n),
        n
      ).toBe(true)
    )
  })

  test('[C4#3] [C4#4] [C4#21] [C4#23] every vector has its id, notation, category, section and level', () => {
    FILE.vectors.forEach(v => {
      expect(typeof v.id).toBe('number')
      expect(typeof v.notation).toBe('string')
      expect(typeof v.category).toBe('string')
      expect(SPEC).toMatch(
        new RegExp(`^#+ ${v.section.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}[ .]`, 'm')
      )
      expect([1, 2, 3, 4]).toContain(v.conformanceLevel)
    })
  })

  test('[C4#5] [C4#29] seedRolls stand in for the random source', () => {
    expect(evaluate(requestFor(vector(3)))).toMatchObject({ pool: [3, 5, 2], total: 10 })
  })

  test('[C4#6] [C4#14] several die expressions take the values in written order, and answer as one pool', () => {
    expect(vector(66).seedRolls).toEqual([3, 4, 8])
    expect(vector(66).expectedPool).toEqual([3, 4, 8])
    expect(judge(vector(66), evaluate(requestFor(vector(66)))).passed).toBe(true)
    // A pool group's members, one after another.
    expect(vector(149).expectedPool).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(judge(vector(149), evaluate(requestFor(vector(149)))).passed).toBe(true)
  })

  test('[C4#7] on a Custom Faces die a value is a 1-based face position', () => {
    expect(vector(31).seedRolls).toEqual([2, 1])
    expect(vector(31).expectedPool).toEqual(['ice', 'fire'])
  })

  test('[C4#8] on a Fate, Zero-Bias or Coin die a value is the face shown', () => {
    expect(vector(156).seedRolls).toEqual([1, 0, 1, 1])
    expect(vector(156).expectedTotal).toBe(3)
    expect(judge(vector(156), evaluate(requestFor(vector(156)))).passed).toBe(true)
    expect(vector(5).seedRolls).toEqual([-1, 0, 1, 1])
    expect(vector(5).expectedPool).toEqual([-1, 0, 1, 1])
    expect(vector(34).seedRolls).toEqual([0])
    expect(judge(vector(5), evaluate(requestFor(vector(5)))).passed).toBe(true)
    expect(judge(vector(34), evaluate(requestFor(vector(34)))).passed).toBe(true)
  })

  test('[C4#9] [C4#10] [C4#11] the further-roll fields form one queue in field order', () => {
    const v = vector(55)
    expect(v.explodeRolls).toBeDefined()
    expect(requestFor(v)).toMatchObject({ seedRolls: v.seedRolls, explodeRolls: v.explodeRolls })
    expect(judge(v, evaluate(requestFor(v))).passed).toBe(true)
  })

  test('[C4#12] a sequence roll is the value on its sequence die', () => {
    expect(vector(39).sequenceRolls).toEqual([3])
    expect(vector(39).expectedPool).toEqual([6, 2, 5, 3])
  })

  test('[C4#13] Unique rerolls are rerollRolls; Wild Die rolls are compoundRolls', () => {
    expect(vector(35).rerollRolls).toBeDefined()
    expect(vector(91).compoundRolls).toBeDefined()
  })

  test('[C4#15] expectedTotal is null where there is none', () => {
    expect(vector(31).expectedTotal).toBeNull()
  })

  test('[C4#16] [C4#17] [C4#38] a repeated notation answers one pool and total per evaluation', () => {
    const v = vector(106)
    expect(v.expectedResults).toHaveLength(2)
    expect(judge(v, { pool: [6, 3, 2, 4, 4, 5], total: 24 }).passed).toBe(false)
    expect(judge(v, evaluate(requestFor(v))).passed).toBe(true)
  })

  test('[C4#20] [C4#37] error vectors carry expectedError and pass only on an error with no result', () => {
    expect(FILE.vectors.filter(v => v.expectedError).length).toBe(
      FILE.conformanceLevels.errorCases.length
    )
    expect(judge(vector(28), { error: 'x' }).passed).toBe(true)
    expect(judge(vector(28), { error: 'x', pool: [1], total: 1 }).passed).toBe(false)
  })

  test('[C4#25] a note explains a result that is not obvious', () => {
    expect(FILE.vectors.some(v => typeof v.note === 'string' && v.note.length > 0)).toBe(true)
  })

  test('[C4#26] [C4#30] [C4#31] [C4#32] unseeded vectors check faces, distinctness and the sum', () => {
    expect(vector(31).unseeded).toBeDefined()
    expect(vector(33).unseeded?.distinct).toBe(true)
    expect(vector(51).unseeded).toBeDefined()
    expect(judge(vector(33), { pool: [2, 5, 3], total: 10, seeded: false }).passed).toBe(true)
    expect(judge(vector(33), { pool: [2, 2, 3], total: 7, seeded: false }).passed).toBe(false)
    expect(judge(vector(51), { pool: [6, 4], total: 10, seeded: false }).passed).toBe(true)
  })

  test('[C4#27] conformanceLevels lists the ids each level requires', () => {
    expect(FILE.conformanceLevels).toEqual(levelsOf(FILE.vectors))
  })

  test('[C4#28] the file follows the JSON Schema published beside it', () => {
    expect(schema.$id).toBe('https://notation.randsum.dev/conformance/conformance.schema.json')
    expect((FILE as { $schema?: string }).$schema).toBe(schema.$id)
  })
})
