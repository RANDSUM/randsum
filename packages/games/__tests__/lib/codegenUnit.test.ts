import { describe, expect, test } from 'bun:test'
import { generateCode } from '../../src/lib/codegen'
import { SchemaError } from '../../src/lib/errors'

describe('generateCode with invalid spec', () => {
  test('throws SchemaError for invalid spec', async () => {
    const badSpec = { name: 'bad' } as never
    try {
      await generateCode(badSpec)
      expect(true).toBe(false)
    } catch (e) {
      expect(e).toBeInstanceOf(SchemaError)
      expect((e as SchemaError).code).toBe('INVALID_SPEC')
      expect((e as SchemaError).message).toContain('Invalid spec')
    }
  })
})

describe('codegen for specToFilename', () => {
  test('specToFilename is re-exported', async () => {
    const { specToFilename } = await import('../../src/lib/codegen')
    expect(specToFilename('My Cool Game')).toBe('my-cool-game')
    expect(specToFilename('Test & Fun!')).toBe('test--fun')
  })
})
