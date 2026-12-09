import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, test } from 'bun:test'

import { generateCode } from '../../src/lib/codegen'
import { resolveExternalRefs } from '../../src/lib/externalRefResolver'
import { formatGeneratedCode } from '../../src/lib/formatGeneratedCode'
import type { RandSumSpec } from '../../src/lib/types'

const packageDir = join(import.meta.dirname, '..', '..')
const srcDir = join(packageDir, 'src')
const specFiles = readdirSync(packageDir).filter(f => f.endsWith('.randsum.json'))

describe('codegen snapshot tests', () => {
  for (const specFile of specFiles) {
    const absPath = join(packageDir, specFile)
    const raw: unknown = JSON.parse(readFileSync(absPath, 'utf-8'))
    const spec = raw as RandSumSpec
    const expectedFile = join(srcDir, `${spec.shortcode}.generated.ts`)

    test(
      `${specFile} matches checked-in ${spec.shortcode}.generated.ts`,
      async () => {
        const resolved = await resolveExternalRefs(spec)
        const code = await generateCode(resolved)
        const formatted = formatGeneratedCode(code, expectedFile)
        const checkedIn = readFileSync(expectedFile, 'utf-8')
        expect(formatted).toBe(checkedIn)
      },
      { timeout: 120_000 }
    )
  }
})
