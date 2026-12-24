// The lexicon names every feature the spec defines; roller implements each one
// in a modifier module (src/core/modifiers/) or as an arithmetic operator. A new
// feature in a release of @randsum/notation-spec fails here until it has one.
import { describe, expect, test } from 'bun:test'
import { LEXICON } from '../../src/core/lexicon.generated'
import { ARITHMETIC, MODULES, TEXT, moduleOfOption } from '../../src/core/modifiers'

describe('modifier modules', () => {
  const implemented = new Set([
    ...MODULES.flatMap(m => m.features),
    ...ARITHMETIC.map(a => a.feature)
  ])

  test.each(LEXICON.features.map(f => f.name))('the lexicon feature %s has a module', name => {
    expect(implemented.has(name)).toBe(true)
  })

  test('every module names only lexicon features', () => {
    const known = new Set(LEXICON.features.map(f => f.name))
    expect([...implemented].filter(name => !known.has(name))).toEqual([])
  })

  test.each(Object.keys(TEXT))('the options key %s is read by one module or is arithmetic', key => {
    const owners = MODULES.filter(m => m.options.includes(key as never))
    const arithmetic = ARITHMETIC.some(a => a.option === key)
    expect(owners.length + (arithmetic ? 1 : 0)).toBe(1)
    expect(moduleOfOption(key) === undefined).toBe(arithmetic)
  })

  test("a module's category is its feature's verb in the lexicon", () => {
    const verbs = new Map(LEXICON.features.map(f => [f.name, f.verb === 'None' ? 'Order' : f.verb]))
    for (const module of MODULES) {
      for (const key of module.options) {
        expect(module.features.map(f => verbs.get(f))).toContain(TEXT[key].category)
      }
    }
  })
})
