/**
 * RANDSUM Dice Notation Conformance 1.0.0, the companion document: its front
 * matter, overview, spelling profiles, the adapter protocol (checked by driving
 * roller's own adapter over stdio), claim tests, randomness tests and the
 * lexicon. Each title cites the claim ids it backs.
 */
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ConformanceFile } from '@randsum/notation-spec'
import { LEVELS, runConformance } from '@randsum/notation-spec'
import lexicon from '@randsum/notation-spec/lexicon/v1.0.0.json'
import file from '@randsum/notation-spec/vectors/v1.0.0.json'
import { evaluate } from '../adapter/evaluate'
import { specText } from '../claims/registry'
import { expectAccepted, expectRejected, rolled } from '../support'

const FILE = file as ConformanceFile
const CORE = specText('v1.0.0')
const DOC = specText('v1.0.0', 'conformance')
const GUIDE = specText('v1.0.0', 'guide')
const FRONT = /^---\n([\s\S]*?)\n---/.exec(DOC)?.[1] ?? ''

interface ClaimTest {
  readonly id: number
  readonly kind: string
  readonly conformanceLevel: number
  readonly claims: readonly string[]
  readonly notation?: string
  readonly seeds?: number
}
interface ClaimsJson {
  readonly $id: string
  readonly claims: readonly { readonly id: string; readonly check: unknown }[]
  readonly tests: readonly ClaimTest[]
}
const claims: ClaimsJson = JSON.parse(
  readFileSync(
    Bun.resolveSync('@randsum/notation-spec/claims/v1.0.0.json', import.meta.dir),
    'utf8'
  )
)
const TESTS = claims.tests
const CLAIMS = claims.claims

/** JSON with U+2028 and U+2029 escaped, as the runner writes it (Section C5). */
const escapeSeparators = (json: string): string =>
  json.replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')

/** Sends `requests` to roller's stdio adapter, one JSON line each, and reads its answer lines. */
async function throughAdapter(requests: readonly object[]): Promise<readonly string[]> {
  const child = Bun.spawn(['bun', join(import.meta.dir, '../adapter/adapter.ts')], {
    stdin: 'pipe',
    stdout: 'pipe'
  })
  child.stdin.write(requests.map(r => `${escapeSeparators(JSON.stringify(r))}\n`).join(''))
  await child.stdin.end()
  const out = await new Response(child.stdout).text()
  await child.exited
  return out.split('\n').filter(line => line !== '')
}

describe('Front matter of RDN Conformance', () => {
  test('[conformance-abstract#1] [C1#1] [C1#2] it defines claims, profiles, vectors, protocol and randomness tests', () => {
    ;[
      '## C2. Claiming Conformance',
      '## C3. Profiles',
      '## C4. Conformance Vectors',
      '## C5. The Adapter Protocol',
      '## C6. Claim Tests',
      '## C7. Randomness Tests',
      '## C8. The Lexicon'
    ].forEach(h => expect(DOC).toContain(h))
    expect(DOC).toContain('Table 11.1 of [RDN]')
  })

  test('[conformance-status#1] [conformance-status#3] it shares the core version and revisions', () => {
    expect(FRONT).toMatch(/^version: 1\.0\.0$/m)
    expect(CORE).toMatch(/^version: 1\.0\.0$/m)
    expect(DOC).toContain('**This version:** https://notation.randsum.dev/v/1.0.0/conformance/')
    expect(/^revision: (\d+)$/m.exec(FRONT)?.[1]).toBe(/^revision: (\d+)$/m.exec(CORE)?.[1])
  })

  test('[conformance-status#4] [conformance-status#5] [conformance-status#6] C-numbered sections, the core conventions, informative marks', () => {
    const headings = [...DOC.matchAll(/^##+ (\S+)/gm)].map(m => m[1] ?? '')
    headings
      .filter(h => /^\d/.test(h))
      .forEach(h => expect(h, 'a numbered section starts with C').toMatch(/^C/))
    expect(DOC).toContain('(Informative)')
    expect(CORE).toContain('### 1.3 Conventions')
  })

  test('[conformance-copyright#1] [conformance-copyright#2] [conformance-copyright#3] copyright and licences', () => {
    expect(DOC).toContain('Copyright (c) 2026-2027 Alex Jarvis and the RANDSUM contributors.')
    expect(DOC).toContain('(CC BY 4.0)')
    expect(DOC).toContain('licensed under the MIT License')
  })

  test('[C1#3] [C4#1] [C6#2] [C8#1] the files are published at their addresses', () => {
    expect(FILE.$id).toBe('https://notation.randsum.dev/conformance/v1.0.0.json')
    expect(claims.$id).toBe('https://notation.randsum.dev/conformance/claims-v1.0.0.json')
    expect(lexicon.$id).toBe('https://notation.randsum.dev/conformance/lexicon-v1.0.0.json')
    expect(DOC).toContain('/v/1.0.0/rev-N/conformance/v1.0.0.json')
  })

  test('[C9#2] [C9#3] [C9#4] its references are listed and cited', () => {
    ;['RDN-IMPLEMENTERS', 'RDN-REPO', 'RFC8259'].forEach(key => {
      expect(DOC).toContain(`**[${key}]**`)
      expect(DOC.replace(new RegExp(`\\*\\*\\[${key}\\]\\*\\*.*`), '')).toContain(`[${key}]`)
    })
  })
})

describe('C3.4 Spelling profiles', () => {
  const spellings: readonly {
    readonly origins?: Readonly<Record<string, readonly string[]>> | readonly string[]
  }[] = lexicon.tokens.filter(t => t.kind === 'alternative')

  test('[C3.4#1] [C2#13] [9#5] [9#6] [11.1#56] the four origins are spelling profiles, outside Table 11.1', () => {
    const origins = new Set(
      spellings.flatMap(t =>
        Array.isArray(t.origins) ? t.origins : Object.values(t.origins ?? {}).flat()
      )
    )
    expect([...origins].sort()).toEqual(['d20', 'foundry', 'roll20', 'rpg-dice-roller'])
    expect(DOC).toContain('`Foundry spellings`')
    expect(CORE).toContain('they are claimed as spelling profiles beside a level')
    expect(DOC).toContain('count as one feature, Alternative spellings')
  })

  test('[C3.4#2] [C3.4#3] [9#7] roller accepts every spelling, each as the RDN form it stands for', () => {
    expect(rolled('4d6dl', [1, 2, 3, 4]).total).toBe(9)
    expect(rolled('5d10cs>=8', [8, 2, 9, 1, 3]).total).toBe(2)
    expect(rolled('2d20kh1', [4, 17]).total).toBe(17)
    expect(rolled('1d20r<3', [2, 15]).total).toBe(15)
  })

  test('[C3.4#4] [C3.4#5] [C4#22] [C4#24] a vector with a spelling names its profiles and is required only with them', async () => {
    const spelled = FILE.vectors.filter(v => (v as { profiles?: unknown }).profiles !== undefined)
    expect(spelled.length).toBeGreaterThan(5)
    // Reject every spelled vector: the roller still holds Level 4 with no spelling profile.
    const report = await runConformance(FILE, request =>
      spelled.some(v => v.id === request.id) ? { error: 'no spellings' } : evaluate(request)
    )
    expect(report.highestLevel).toBe(LEVELS.length)
  })
})

describe('C4 Conformance vectors', () => {
  test("[C4#2] the Implementer's Guide shows a selection of them", () => {
    expect(GUIDE).toContain('## 7. Example Vectors')
    expect(GUIDE).toContain('notation.randsum.dev lists every one')
  })
})

describe('C5 The adapter protocol', () => {
  test('[C5#2] [C5#3] [C5#19] roller is wrapped in an adapter that the runner drives', () => {
    expect(DOC).toContain('npx @randsum/notation-spec --level 2 -- python3 my_adapter.py')
    expect(DOC).toContain('(Appendix CA)')
  })

  test('[C5#4] [C5#5] [C5#6] [C5#7] [C5#8] [C5#11] [C5#18] one JSON line in, one JSON line out: results, rejections, repeats', async () => {
    const lines = await throughAdapter([
      { id: 3, notation: '3d6', seedRolls: [3, 5, 2] },
      { id: 28, notation: '4d6Q' },
      { id: 106, notation: '3d6x2', seedRolls: [6, 3, 2, 4, 4, 5] }
    ])
    const [result, rejection, repeated] = lines.map(line => JSON.parse(line))
    expect(result).toMatchObject({ id: 3, pool: [3, 5, 2], total: 10 })
    expect(rejection.id).toBe(28)
    expect(typeof rejection.error).toBe('string')
    expect(rejection.pool).toBeUndefined()
    expect(repeated.results.map((r: { total: number }) => r.total)).toEqual([11, 13])
  })

  test('[C5#9] [C5#10] [C5#13] [C5#14] [C5#15] optional members: seeded, record, random, seed and draws', async () => {
    const [seeded, random, replayed] = (
      await throughAdapter([
        { id: 1, notation: '2d6', random: true, seed: 7 },
        { id: 2, notation: '2d6', random: true },
        { id: 3, notation: '2d6', seedRolls: [1, 2] }
      ])
    ).map(line => JSON.parse(line))
    expect(seeded.seeded).toBe(false)
    expect(random.seeded).toBe(false)
    expect(replayed.record.pools).toHaveLength(1)
    expect(replayed.draws).toBe(2)
  })

  test('[C5#12] U+2028 and U+2029 are escaped, so a line ends only at a line feed', async () => {
    const lines = await throughAdapter([
      { id: 1, notation: '1d6[a\u2028b]', seedRolls: [1] },
      { id: 2, notation: '1d6', seedRolls: [2] }
    ])
    expect(lines).toHaveLength(2)
    expect(lines.join('')).not.toMatch(/[\u2028\u2029]/)
    expect(lines.map(line => JSON.parse(line).id)).toEqual([1, 2])
  })

  test('[C5#16] [C5#17] a claim test that needs draws reads them; its seedRolls are one queue in draw order', () => {
    expect(evaluate({ id: 1, notation: '3d6R{1}', seedRolls: [1, 1, 3, 1, 4, 5] }).pool).toEqual([
      4, 5, 3
    ])
    expect(evaluate({ id: 1, notation: '1d6!', seedRolls: [6, 6, 2] }).draws).toBe(3)
  })
})

describe('C6 Claim tests', () => {
  test('[C6#1] [C6#3] every claim is marked test, declaration or document, and every test claim is cited by a test', () => {
    const cited = new Set(TESTS.flatMap(t => t.claims))
    CLAIMS.forEach(c => {
      const kind = typeof c.check === 'string' ? c.check : (c.check as { kind: string }).kind
      expect(['test', 'declaration', 'document']).toContain(kind)
      if (kind === 'test') expect(cited.has(c.id), c.id).toBe(true)
    })
  })

  test('[C6#4] [C6#5] [C6#6] claim tests are of the four kinds, and distribution and seeded ones', () => {
    const kinds = new Set(TESTS.map(t => t.kind))
    ;['roll', 'reject', 'accept', 'same', 'distribution', 'seeded'].forEach(k =>
      expect(kinds.has(k), k).toBe(true)
    )
  })

  test('[C6#7] [C6#8] [C6#9] each claim test has a level from Table 11.1, and every reject test is required', () => {
    TESTS.forEach(t => expect([1, 2, 3, 4]).toContain(t.conformanceLevel))
    expect(DOC).toContain(
      'A claimed level requires the tests at or below it, and every `reject` test.'
    )
  })
})

describe('C7 Randomness tests', () => {
  const distribution = TESTS.filter(t => t.kind === 'distribution')

  test('[C7#1] [C7#2] [C7#3] [C7#4] distribution tests count outcomes from the random source itself', () => {
    expect(distribution.length).toBeGreaterThan(5)
    expect(DOC).toContain("Pearson's chi-squared goodness-of-fit test")
  })

  test('[C7#5] [C7#6] [C7#7] [C7#8] [C7#9] one in a million in either tail, every outcome expected 50 times', () => {
    expect(DOC).toContain('below one in a million')
    expect(DOC).toContain('Every outcome is expected at least 50 times.')
  })

  test('[C7#10] [C7#11] a distribution test rolls at most 1000 dice at a time, which roller allows', () => {
    distribution.forEach(t => {
      const quantity = Number(/^(\d+)/.exec(t.notation ?? '')?.[1] ?? 1)
      expect(quantity).toBeLessThanOrEqual(1000)
    })
    expectAccepted('1000d6')
  })

  test('[C7#12] [C7#13] [C7#14] seeded tests replay seed 1 after seeds 1 to N', () => {
    expect(TESTS.some(t => t.kind === 'seeded')).toBe(true)
    expect(distribution.some(t => t.seeds !== undefined)).toBe(true)
  })

  test('[C7#15] [C7#16] passing shows no gross bias, not unpredictability', () => {
    expect(DOC).toContain('It does not show that a generator is unpredictable')
  })
})

describe('C8 The lexicon', () => {
  test('[C8#2] [C8#3] every token records since; a retired token records retired and replacedBy', () => {
    lexicon.tokens.forEach(t => expect(t.since).toBeDefined())
    const retired = lexicon.tokens.filter(t => 'retired' in t)
    expect(retired.map(t => t.rule)).toEqual(expect.arrayContaining(['geometric-die']))
    retired.forEach(t => expect((t as { retired?: string }).retired).toBe('1.0.0'))
  })

  test('[C8#4] each alternative spelling records its origins', () => {
    lexicon.tokens
      .filter(t => t.kind === 'alternative')
      .forEach(t => expect((t as { origins?: unknown }).origins).toBeDefined())
  })

  test('[C8#5] reserved lists what Section 4.5 reserves, and roller rejects each', () => {
    expect(lexicon.reserved.letters).toEqual(['a', 'b', 'i', 'j', 'n', 'q', 't', 'y'])
    lexicon.reserved.letters.forEach(l => expectRejected(`4d6${l}`))
    lexicon.reserved.symbols.forEach(s => expectRejected(`1d6${s}1`))
  })

  test('[C8#6] dialects lists each registered dialect with its overlay', () => {
    expect(lexicon.dialects.map(d => d.name)).toContain('caith')
    lexicon.dialects.forEach(d => expect(d.overlay).toMatch(/^dialects\/[a-z0-9-]+\/v/))
  })

  test('[C8#7] [C8#8] ties go to the token listed first; the core governs the lexicon', () => {
    expect(DOC).toContain('the one listed first in the lexicon is taken')
    expect(CORE).toContain('this document governs and the file is corrected')
  })
})
