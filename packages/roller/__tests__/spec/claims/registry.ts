import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * One claim of the spec. A test backs it by citing its id in brackets in its title
 * (`[6.3#2]`). The claims live in `@randsum/notation-spec`'s `claims/v<version>.json`,
 * beside the claim tests that check any implementation through the adapter.
 */
export interface ClaimRecord {
  readonly id: string
  readonly text: string
}

export interface ClaimRegistry {
  readonly claims: readonly ClaimRecord[]
  /** Ids of claims the spec no longer makes. Never handed out again. */
  readonly retired: readonly string[]
}

export const ROOT: string = join(import.meta.dir, '../../../../..')
export const REGISTRY_PATH: string = fileURLToPath(
  import.meta.resolve('@randsum/notation-spec/claims/v1.0.0.json')
)

/** Where a test that backs a claim may live: every test that runs in CI on roller's spec. */
export const TEST_ROOTS: readonly string[] = ['packages/roller/__tests__/spec']

/**
 * A document of the spec, as `@randsum/notation-spec` publishes it: the core
 * (`specText('v1.0.0')`), or RDN Conformance and the Implementer's Guide
 * (`specText('v1.0.0', 'conformance')`, `specText('v1.0.0', 'guide')`).
 */
export function specText(version: string, document?: 'conformance' | 'guide'): string {
  const path = document === undefined ? `spec/${version}.md` : `spec/${document}/${version}.md`
  return readFileSync(fileURLToPath(import.meta.resolve(`@randsum/notation-spec/${path}`)), 'utf8')
}

export function loadRegistry(): ClaimRegistry {
  return JSON.parse(readFileSync(REGISTRY_PATH, 'utf8')) as ClaimRegistry
}

const CITATION = /\[((?:\d+(?:\.\d+)*|[A-Z]{1,2}\d*(?:\.\d+)*|[a-z]+(?:-[a-z]+)*)#\d+)\]/g

function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return testFiles(path)
    return /\.test\.ts$/.test(entry.name) ? [path] : []
  })
}

/** Every claim id a test cites, with the files that cite it. */
export function citations(): ReadonlyMap<string, readonly string[]> {
  const found = new Map<string, string[]>()
  TEST_ROOTS.flatMap(root => testFiles(join(ROOT, root))).forEach(file => {
    const source = readFileSync(file, 'utf8')
    const relative = file.slice(ROOT.length + 1)
    new Set([...source.matchAll(CITATION)].map(m => m[1] as string)).forEach(id => {
      found.set(id, [...(found.get(id) ?? []), relative])
    })
  })
  return found
}
