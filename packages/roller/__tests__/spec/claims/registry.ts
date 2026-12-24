import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** One claim of the spec. A test backs it by citing its id in brackets in its title (`[6.3#2]`). */
export interface ClaimRecord {
  readonly id: string
  readonly text: string
}

export interface ClaimRegistry {
  /** The spec file these claims come from, relative to the repo root. */
  readonly spec: string
  readonly claims: readonly ClaimRecord[]
  /** Ids of claims the spec no longer makes. Never handed out again. */
  readonly retired: readonly string[]
}

export const ROOT: string = join(import.meta.dir, '../../../../..')
export const REGISTRY_PATH: string = join(import.meta.dir, 'v0.10.0.json')

/** Where a test that backs a claim may live: every test that runs in CI on roller's spec. */
export const TEST_ROOTS: readonly string[] = [
  'packages/roller/__tests__/spec',
  'packages/notation-spec/__tests__'
]

export function loadRegistry(): ClaimRegistry {
  return JSON.parse(readFileSync(REGISTRY_PATH, 'utf8')) as ClaimRegistry
}

/** The section part of a claim id: `6.5.2` of `6.5.2#3`. */
export function sectionOfId(id: string): string {
  return id.slice(0, id.lastIndexOf('#'))
}

const CITATION = /\[((?:\d+(?:\.\d+)*|[A-Z](?:\.\d+)*|[a-z]+)#\d+)\]/g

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
