/**
 * Tests for the spec's claims about conformance (Section 10) and the vectors
 * (Section 11.3). Each title cites the claim ids it checks; the claim registry
 * and the coverage test that reads these citations live in
 * packages/roller/__tests__/spec/.
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { evaluate } from '../examples/randsum-roller/evaluate'
import { LEVELS, levelsOf } from '../src/levels'
import { badgeMarkdown, judge, requestFor, runConformance } from '../src/runner'
import type { ConformanceFile, ConformanceVector } from '../src/types'
import schema from '../schema/conformance.schema.json'
import file from '../vectors/v0.11.0.json'

const FILE = file as ConformanceFile
const SPEC = readFileSync(join(import.meta.dir, '../spec/v0.11.0.md'), 'utf8')
const vector = (id: number): ConformanceVector => {
  const found = FILE.vectors.find(v => v.id === id)
  if (found === undefined) throw new Error(`no vector ${id}`)
  return found
}

/** Table 10.1: a feature, the notation that exercises it, its sections and its level. */
const FEATURES: readonly (readonly [string, RegExp, readonly string[], number])[] = [
  ['[10.1#4] Standard dice', /^\d*d\d+$/i, ['4.1'], 1],
  ['[10.1#5] Additional die expressions', /\dd\d+[+-]\d*d\d+/i, ['8.7'], 1],
  ['[10.1#47] Plus', /^\d+d6\+\d$/i, ['6.6.4'], 1],
  ['[10.1#48] Minus', /^\d+d6-\d$/i, ['6.7.4'], 1],
  ['[10.1#49] Multiply', /^2d6\*3$/, ['6.6.3'], 1],
  ['[10.1#50] Arithmetic precedence, numbers first', /^[^(]*\d\*|^\d+\*/, ['8.7'], 1],
  ['[10.1#9] Drop lowest / highest', /^\d+d6[LH]\d*$/i, ['6.5.4'], 1],
  ['[10.1#10] Keep highest / lowest', /K|kl|kh/i, ['6.7.1'], 1],
  ['[10.1#11] Case insensitivity, whitespace', /./, ['8.1', '8.2'], 1],
  ['[10.1#12] Rejecting invalid notation', /./, ['9.5'], 1],
  ['[10.1#13] Condition expressions', /\{/, ['5.2'], 2],
  ['[10.1#14] Conditional drop', /D\{/, ['6.5.4'], 2],
  ['[10.1#15] Reroll', /R\{/, ['6.5.2'], 2],
  ['[10.1#16] Reroll Once', /ro\{/, ['6.7.3'], 2],
  ['[10.1#17] Explode', /!$/, ['6.5.6'], 2],
  ['[10.1#18] Conditional explode', /!\{/, ['6.5.6'], 2],
  ['[10.1#19] Count', /#\{/, ['6.6.2'], 2],
  ['[10.1#20] Count Successes', /S\{/, ['6.7.7'], 2],
  ['[10.1#21] Count Failures', /F\{/, ['6.7.8'], 2],
  ['[10.1#51] Parentheses, unary minus', /\(/, ['8.7'], 2],
  ['[10.1#22] Cap', /C\{/, ['6.4.2'], 3],
  ['[10.1#23] Replace', /V\{/, ['6.4.3'], 3],
  ['[10.1#24] Compound', /!!\d*$/, ['6.5.8'], 3],
  ['[10.1#25] Penetrate', /!p\d*$/, ['6.5.9'], 3],
  ['[10.1#26] Unique', /U/, ['6.5.3'], 3],
  ['[10.1#27] Keep Middle', /KM/i, ['6.7.2'], 3],
  ['[10.1#28] Multiply Total', /\*\*/, ['6.7.6'], 3],
  ['[10.1#52] Integer Divide', /\/\//, ['6.6.5'], 3],
  ['[10.1#53] Modulo', /%\d/, ['6.6.6'], 3],
  ['[10.1#54] Pool groups', /^\{/, ['8.10'], 3],
  ['[10.1#31] Sort', /s[ad]$/, ['6.8.1'], 3],
  ['[10.1#32] Annotations', /\[/, ['6.8.2'], 3],
  ['[10.1#33] Custom Faces dice', /d\{/, ['4.2'], 3],
  ['[10.1#34] Percentile dice', /d%/, ['4.5.1'], 3],
  ['[10.1#35] Fate and Extended Fudge dice', /dF/, ['4.5.2'], 3],
  ['[10.1#36] Zero-Bias dice', /^z/, ['4.5.3'], 4],
  ['[10.1#37] Geometric dice', /^\d*g/, ['4.3'], 4],
  ['[10.1#38] Draw dice', /DD/, ['4.4'], 4],
  ['[10.1#39] Explode Sequence', /!s\{/, ['6.5.7'], 4],
  ['[10.1#40] Inflation', /!i/, ['6.7.9'], 4],
  ['[10.1#41] Reduction', /!r/, ['6.7.10'], 4],
  ['[10.1#42] Wild Die', /W/, ['6.5.10'], 4],
  ['[10.1#43] Conditional compound / penetrate', /!(!|p)\{/, ['6.5.8', '6.5.9'], 4],
  ['[10.1#44] Margin of Success', /ms\{/, ['6.7.5'], 4],
  ['[10.1#45] Repeat', /x\d+$/, ['6.8.3'], 4],
  ['[10.1#55] Explode Once', /!o/i, ['6.5.11'], 4],
  ['[10.1#56] Explode Limit', /!\d/, ['6.5.12'], 4],
  ['[10.1#57] Subtract Failures', /sf\{/i, ['6.6.7'], 4],
  ['[10.1#58] Deduct Failures', /df\{/i, ['6.6.8'], 4],
  ['[10.1#59] Margin Below', /ms\{</i, ['6.6.9'], 4],
  ['[10.1#60] Coins', /dc/i, ['4.5.4'], 4],
  ['[10.1#61] Alternative spellings', /./, ['8.9'], 4]
]

describe('10 Conformance levels', () => {
  test('[10#1] [10.1#3] four levels: Core, VTT Baseline, Extended, Full', () => {
    expect(LEVELS.map(l => l.name)).toEqual(['Core', 'VTT Baseline', 'Extended', 'Full'])
    expect(SPEC).toContain('**Table 10.1: Feature levels**')
  })

  test('[10#2] each level is a strict superset of the one before', () => {
    const { level1_core, level2_vtt, level3_extended, level4_full } = FILE.conformanceLevels
    const chain = [level1_core, level2_vtt, level3_extended, level4_full]
    chain.slice(1).forEach((ids, i) => {
      const lower = chain[i] ?? []
      expect(lower.every(id => ids.includes(id))).toBe(true)
      expect(ids.length).toBeGreaterThan(lower.length)
    })
  })

  test('[10#3] [10#4] the survey names the seven platforms of Section 15.2; Table 10.1 alone defines the levels', () => {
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

  test('[10.1#1] [10.1#2] Table 10.1 assigns each feature exactly one level', () => {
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
  test('[10.6#1] a level needs every vector of it and of every lower level, error vectors included', async () => {
    const report = await runConformance(FILE, request =>
      request.id === 28 ? { pool: [1], total: 1 } : evaluate(request)
    )
    expect(report.highestLevel).toBe(0)
  })

  test('[10.6#2] [10.6#7] a claim names the version and the level', () => {
    expect(SPEC).toContain('RDN 0.11.0 Level 2 (VTT Baseline) conformant')
    expect(badgeMarkdown(FILE.specVersion, 2)).toContain('0.11.0')
  })

  test('[10.6#4] [10.6#5] [10.6#6] features beyond a level do not lift the claim, and must behave', async () => {
    // Fail one Level 3 vector: the roller then claims Level 2 though it supports Level 3 features.
    const level3 = FILE.conformanceLevels.level3_extended.find(
      id => !FILE.conformanceLevels.level2_vtt.includes(id)
    )
    const report = await runConformance(FILE, request =>
      request.id === level3 ? { pool: [0], total: 0 } : evaluate(request)
    )
    expect(report.highestLevel).toBe(2)
  })

  test('[11.4#1] [1.4#9] the vectors file, the spec and the badges name one version', () => {
    expect(FILE.specVersion).toBe('0.11.0')
    expect(SPEC).toMatch(/^---\n[\s\S]*?version: 0\.11\.0\n/)
    expect(SPEC).toContain('### 10.7 Conformance Badges')
    expect(SPEC).toContain('### G.15')
  })
})

describe('11.3 Conformance vectors', () => {
  test('[11.3#1] [11.3#32] [15.1#11] the vectors are a JSON file whose $id is the served address', () => {
    expect(FILE.$id).toBe('https://notation.randsum.dev/conformance/v0.11.0.json')
  })

  test('[11.3#3] Appendix G lists every vector', () => {
    const appendix = SPEC.slice(SPEC.indexOf('## Appendix G'))
    FILE.vectors.forEach(v => expect(appendix).toMatch(new RegExp(`\\|\\s*${v.id}\\s*\\|`)))
  })

  test('[11.3#4] [11.3#5] [11.3#19] [11.3#20] every vector has its id, notation, category, section and level', () => {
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

  test('[11.3#6] [11.3#25] seedRolls stand in for the random source', () => {
    expect(evaluate(requestFor(vector(3)))).toMatchObject({ pool: [3, 5, 2], total: 10 })
  })

  test('[11.3#7] [11.3#34] several die expressions take the values in written order, and answer as one pool', () => {
    expect(vector(66).seedRolls).toEqual([3, 4, 8])
    expect(vector(66).expectedPool).toEqual([3, 4, 8])
    expect(judge(vector(66), evaluate(requestFor(vector(66)))).passed).toBe(true)
    // A pool group's members, one after another.
    expect(vector(149).expectedPool).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(judge(vector(149), evaluate(requestFor(vector(149)))).passed).toBe(true)
  })

  test('[11.3#8] on a Custom Faces die a value is a 1-based face position', () => {
    expect(vector(31).seedRolls).toEqual([2, 1])
    expect(vector(31).expectedPool).toEqual(['ice', 'fire'])
  })

  test('[11.3#33] on a Fate, Zero-Bias or Coin die a value is the face shown', () => {
    expect(vector(156).seedRolls).toEqual([1, 0, 1, 1])
    expect(vector(156).expectedTotal).toBe(3)
    expect(judge(vector(156), evaluate(requestFor(vector(156)))).passed).toBe(true)
    expect(vector(5).seedRolls).toEqual([-1, 0, 1, 1])
    expect(vector(5).expectedPool).toEqual([-1, 0, 1, 1])
    expect(vector(34).seedRolls).toEqual([0])
    expect(judge(vector(5), evaluate(requestFor(vector(5)))).passed).toBe(true)
    expect(judge(vector(34), evaluate(requestFor(vector(34)))).passed).toBe(true)
  })

  test('[11.3#9] [11.3#10] [11.3#11] the further-roll fields form one queue in field order', () => {
    const v = vector(55)
    expect(v.explodeRolls).toBeDefined()
    expect(requestFor(v)).toMatchObject({ seedRolls: v.seedRolls, explodeRolls: v.explodeRolls })
    expect(judge(v, evaluate(requestFor(v))).passed).toBe(true)
  })

  test('[11.3#12] a sequence roll is the value on its sequence die', () => {
    expect(vector(39).sequenceRolls).toEqual([3])
    expect(vector(39).expectedPool).toEqual([6, 2, 5, 3])
  })

  test('[11.3#13] Unique rerolls are rerollRolls; Wild Die rolls are compoundRolls', () => {
    expect(vector(35).rerollRolls).toBeDefined()
    expect(vector(91).compoundRolls).toBeDefined()
  })

  test('[11.3#15] expectedTotal is null where there is none', () => {
    expect(vector(31).expectedTotal).toBeNull()
  })

  test('[11.3#16] [11.3#17] [11.3#30] a repeated notation answers one pool and total per evaluation', () => {
    const v = vector(106)
    expect(v.expectedResults).toHaveLength(2)
    expect(judge(v, { pool: [6, 3, 2, 4, 4, 5], total: 24 }).passed).toBe(false)
    expect(judge(v, evaluate(requestFor(v))).passed).toBe(true)
  })

  test('[11.3#18] [11.3#29] error vectors carry expectedError and pass only on an error with no result', () => {
    expect(FILE.vectors.filter(v => v.expectedError).length).toBe(
      FILE.conformanceLevels.errorCases.length
    )
    expect(judge(vector(28), { error: 'x' }).passed).toBe(true)
    expect(judge(vector(28), { error: 'x', pool: [1], total: 1 }).passed).toBe(false)
  })

  test('[11.3#21] a note explains a result that is not obvious', () => {
    expect(FILE.vectors.some(v => typeof v.note === 'string' && v.note.length > 0)).toBe(true)
  })

  test('[11.3#22] [11.3#26] [11.3#27] [11.3#28] unseeded vectors check faces, distinctness and the sum', () => {
    expect(vector(31).unseeded).toBeDefined()
    expect(vector(33).unseeded?.distinct).toBe(true)
    expect(vector(51).unseeded).toBeDefined()
    expect(judge(vector(33), { pool: [2, 5, 3], total: 10, seeded: false }).passed).toBe(true)
    expect(judge(vector(33), { pool: [2, 2, 3], total: 7, seeded: false }).passed).toBe(false)
    expect(judge(vector(51), { pool: [6, 4], total: 10, seeded: false }).passed).toBe(true)
  })

  test('[11.3#23] conformanceLevels lists the ids each level requires', () => {
    expect(FILE.conformanceLevels).toEqual(levelsOf(FILE.vectors))
  })

  test('[11.3#24] the file follows the JSON Schema published beside it', () => {
    expect(schema.$id).toBe('https://notation.randsum.dev/conformance/conformance.schema.json')
    expect((FILE as { $schema?: string }).$schema).toBe(schema.$id)
  })
})
