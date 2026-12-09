import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { expect } from 'bun:test'

import { generateCode } from '../../../src/lib/codegen'
import type { RandSumSpec } from '../../../src/lib/types'
import type { RollRecord } from '@randsum/roller'

/**
 * Compile a spec the way it actually ships — through codegen — and load the generated roll
 * function(s) for runtime assertions. This is the test counterpart to the old runtime
 * interpreter (loadSpec), which was removed so spec semantics live in exactly one place
 * (the code generator). Each spec feature is therefore verified against the real generated
 * output rather than a parallel interpreter.
 *
 * generateCode emits a module whose relative imports (`./types`, `./lib/errors`,
 * `./lib/lookupByRange`) are resolved from `packages/games/src/`. We rewrite them to absolute
 * paths and write the module to a temp file *inside the package* so `@randsum/roller` still
 * resolves via node_modules, then dynamically import it.
 */

const srcDir = fileURLToPath(new URL('../../../src/', import.meta.url))
const tmpDir = fileURLToPath(new URL('../../../.test-tmp/', import.meta.url))

/**
 * Test-facing shape of a compiled roll result. `details` is always optionally accessible (the
 * real GameRollResult omits it entirely when a spec has no details, which is awkward to narrow
 * in tests). `result` is widened to string | number since the harness compiles arbitrary specs.
 */
export interface CompiledResult {
  readonly rolls: readonly RollRecord[]
  readonly total: number
  readonly result: string | number
  readonly details?: Readonly<Record<string, unknown>>
}

export type CompiledRoll = (
  input?: unknown,
  options?: { randomFn?: () => number }
) => CompiledResult

export type CompiledGame = Readonly<Record<string, CompiledRoll>>

export async function compileSpec(spec: RandSumSpec): Promise<CompiledGame> {
  const generated = await generateCode(spec)
  const code = generated
    .replaceAll("from './types'", `from '${srcDir}types'`)
    .replaceAll("from './lib/errors'", `from '${srcDir}lib/errors'`)
    .replaceAll("from './lib/lookupByRange'", `from '${srcDir}lib/lookupByRange'`)
    .replaceAll("from './lib/rollOptions'", `from '${srcDir}lib/rollOptions'`)

  mkdirSync(tmpDir, { recursive: true })
  // A unique name per call, not a per-file counter: under `bun test --parallel` (which
  // isolates every file) each file restarts any counter at 1, so two files would reuse
  // `spec-1.ts`, race on it across workers, and get the module cached for that path.
  const file = `${tmpDir}spec-${crypto.randomUUID()}.ts`
  writeFileSync(file, code, 'utf-8')

  try {
    const mod = (await import(file)) as Record<string, unknown>
    // The generated module also re-exports the SchemaError class (a function); keep only the
    // spec's roll functions so the returned record mirrors the spec's roll keys.
    const nonRollExports = new Set(['SchemaError'])
    const game: Record<string, CompiledRoll> = {}
    for (const [key, value] of Object.entries(mod)) {
      if (typeof value === 'function' && !nonRollExports.has(key)) {
        game[key] = value as CompiledRoll
      }
    }
    return game
  } finally {
    rmSync(file, { force: true })
  }
}

/**
 * Assert that a promise rejects, optionally with a message containing `messageIncludes`.
 * Used for specs that codegen rejects at compile time (e.g. invalid spec, range gaps).
 * Avoids `expect(...).rejects.toThrow()`, whose bun typings trip await-thenable lint.
 */
export async function expectRejects(
  promise: Promise<unknown>,
  messageIncludes?: string
): Promise<void> {
  const outcome = await promise.then(
    () => ({ rejected: false as const }),
    (error: unknown) => ({ rejected: true as const, error })
  )
  expect(outcome.rejected, 'expected promise to reject, but it resolved').toBe(true)
  if (messageIncludes !== undefined && outcome.rejected) {
    expect((outcome.error as Error).message).toContain(messageIncludes)
  }
}
