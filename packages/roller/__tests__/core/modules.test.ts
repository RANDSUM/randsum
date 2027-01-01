// The lexicon names every feature the spec defines; roller implements each one
// in a modifier module (src/core/modifiers/) or as an arithmetic operator. A new
// feature in a release of @randsum/notation-spec fails here until it has one.
import { describe, expect, test } from 'bun:test'
import { LEXICON } from '../../src/core/lexicon.generated'
import { readFileSync } from 'node:fs'
import { ARITHMETIC, MODULES, TEXT, moduleOf } from '../../src/core/modifiers'
import { parse } from '../../src/core/parser'
import type { DiceNode, Expression } from '../../src/core/ast'

describe('modifier modules', () => {
  const implemented = new Set([
    ...MODULES.flatMap(m => m.features),
    ...ARITHMETIC.map(a => a.feature)
  ])

  test.each(LEXICON.features.map(f => f.name))('the lexicon feature %s has a module', name => {
    expect(implemented.has(name)).toBe(true)
  })

  test('every module names only lexicon features', () => {
    // Modifiers are Appendix B's features; arithmetic is named by its tokens (Section 5.3).
    const known = new Set([
      ...LEXICON.features.map(f => f.name),
      ...LEXICON.lexemes.map(t => t.feature)
    ])
    expect([...implemented].filter(name => !known.has(name))).toEqual([])
  })

  // Every modifier the conformance vectors write, as the parser reads it.
  const vectors: { notation: string; valid?: boolean }[] = JSON.parse(
    readFileSync(
      Bun.resolveSync('@randsum/notation-spec/vectors/v1.0.0.json', import.meta.dir),
      'utf8'
    )
  ).vectors
  const dice = (e: Expression): DiceNode[] => {
    switch (e.type) {
      case 'dice':
        return [e]
      case 'unary':
        return dice(e.operand)
      case 'function':
        return dice(e.argument)
      case 'paren':
        return dice(e.inner)
      case 'binary':
        return [...dice(e.left), ...dice(e.right)]
      case 'group':
        return e.members.flatMap(dice)
      default:
        return []
    }
  }
  const written = vectors.flatMap(v => {
    try {
      return dice(parse(v.notation).expression).flatMap(node => node.modifiers)
    } catch {
      return []
    }
  })

  test('the vectors write a modifier of every module', () => {
    const used = new Set(written.map(m => moduleOf(m)))
    expect(MODULES.filter(m => !used.has(m)).map(m => m.features)).toEqual([])
  })

  test("a modifier's category is its feature's verb in the lexicon", () => {
    const verbs = new Map(LEXICON.features.map(f => [f.name, f.verb === 'None' ? 'Order' : f.verb]))
    for (const m of written) {
      const module = moduleOf(m)
      const key = module.option(m as never)
      expect(module.features.map(f => verbs.get(f))).toContain(TEXT[key].category)
    }
  })
})
