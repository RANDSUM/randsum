import { describe, expect, test } from 'bun:test'
import { MODIFIER_DOCS } from '../../src/docs/modifierDocs'
import { MODIFIER_DOCS_BY_NAME, MODIFIER_NOTATION_DOCS } from '../../src/docs/modifierDocData'
import { TEXT } from '../../src/core/modifiers'
import { RANDSUM_MODIFIERS } from '../spec/support'

describe('modifier doc sync', () => {
  test('roller takes exactly 24 modifier options', () => {
    expect(RANDSUM_MODIFIERS.length).toBe(24)
  })

  test("the docs list modifiers in spec priority order, each in its module's category", () => {
    expect(Object.keys(MODIFIER_DOCS_BY_NAME)).toEqual(RANDSUM_MODIFIERS.map(m => m.name))
    for (const { name } of RANDSUM_MODIFIERS) {
      expect(MODIFIER_DOCS_BY_NAME[name]?.[0]?.category).toBe(TEXT[name].category)
    }
  })

  test('every doc surface in MODIFIER_NOTATION_DOCS has a non-empty key', () => {
    for (const doc of MODIFIER_NOTATION_DOCS) {
      expect(typeof doc.key).toBe('string')
      expect(doc.key.length).toBeGreaterThan(0)
    }
  })

  test('MODIFIER_DOCS contains exactly the keys declared in MODIFIER_NOTATION_DOCS', () => {
    const allDocKeys = MODIFIER_NOTATION_DOCS.map(doc => doc.key)
    expect(Object.keys(MODIFIER_DOCS).sort()).toEqual([...allDocKeys].sort())
  })

  test('every doc key is declared exactly once (no duplicates)', () => {
    const allDocKeys = MODIFIER_NOTATION_DOCS.map(doc => doc.key)
    expect(new Set(allDocKeys).size).toBe(allDocKeys.length)
  })

  test('total doc entry count matches expected (34)', () => {
    expect(Object.keys(MODIFIER_DOCS).length).toBe(34)
  })
})
