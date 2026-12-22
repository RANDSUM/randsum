import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '../../..')
const read = (path: string): string => readFileSync(join(root, path), 'utf8')

/** Every name the roller's main entry exports, types included, following `export *`. */
const exportedNames = (path: string): readonly string[] => {
  const source = read(path).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
  const listed = [...source.matchAll(/export (?:type )?\{([^}]*)\}/g)].flatMap(match =>
    (match[1] ?? '')
      .split(',')
      .map(name => name.trim().split(' as ').at(-1) ?? '')
      .filter(Boolean)
  )
  const declared = [
    ...source.matchAll(/export (?:const|function|class|interface|type|enum) (\w+)/g)
  ].map(match => match[1] ?? '')
  const starred = [...source.matchAll(/export \* from '\.\/([^']+)'/g)].flatMap(match =>
    exportedNames(`packages/roller/src/${match[1]}.ts`)
  )
  return [...listed, ...declared, ...starred].map(name => name.replace(/^type /, ''))
}

const docs = ['roller/api-reference.mdx', 'roller/error-handling.mdx', 'notation/api-reference.mdx']
  .map(page => read(`apps/site/src/content/docs/${page}`))
  .join('\n')

describe('roller API reference', () => {
  const names = [...new Set(exportedNames('packages/roller/src/index.ts'))]

  test('reads the export list', () => {
    expect(names).toContain('roll')
    expect(names).toContain('RollOptions')
    expect(names).toContain('NotationParseError')
  })

  test.each(names)('documents %s', name => {
    // A boolean, so a failure names the export instead of printing three pages.
    expect(new RegExp(`\\b${name}\\b`).test(docs)).toBe(true)
  })
})
