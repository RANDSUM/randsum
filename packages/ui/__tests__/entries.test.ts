import { describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import pkg from '../package.json'

// Every file directly in src/, src/native/, src/react/ and src/vue/ is a
// public entry, one per element, component, wrapper or helper, the way lodash
// ships one module per function. src/internal/ is not. The one other export,
// mcp-app-page, is built from mcp-app by scripts/mcp-app-html.ts.
const SRC = join(import.meta.dir, '..', 'src')
const entries = ['', 'native/', 'react/', 'vue/']
  .flatMap(dir =>
    readdirSync(join(SRC, dir))
      .filter(file => /\.ts$/.test(file))
      .map(file => `${dir}${file.replace(/\.ts$/, '')}`)
  )
  .sort()

describe('entries', () => {
  test('every src file has its own subpath export', () => {
    const exported = Object.keys(pkg.exports)
      .filter(
        key => key !== './package.json' && key !== './mcp-app-page' && !key.startsWith('./astro/')
      )
      .map(key => key.slice(2))
      .sort()
    expect(exported).toEqual(entries)
  })

  test('every src file is a build entry', () => {
    const config = readFileSync(join(import.meta.dir, '..', 'bunup.config.ts'), 'utf8')
    const built = [...config.matchAll(/'src\/([\w/-]+)\.ts'/g)].map(([, name]) => name).sort()
    expect(built).toEqual(entries)
  })

  // ssr runs on the server, where bundle size is not what is being guarded
  test('every browser entry has a size limit', () => {
    const limited = pkg['size-limit'].map(({ path }) => path.slice(5, -3)).sort()
    expect(limited).toEqual(entries.filter(entry => entry !== 'ssr'))
  })

  // Lit first, then a wrapper for each framework: every element (a src file
  // that defines a tag) has a React, a Vue and an Astro component. The MCP
  // card only runs inside an MCP host, so it has none.
  test('every element has React, Vue and Astro wrappers', () => {
    const elements = entries.filter(
      entry =>
        !entry.includes('/') &&
        entry !== 'mcp-app' &&
        /\bdefine\('randsum-/.test(readFileSync(join(SRC, `${entry}.ts`), 'utf8'))
    )
    expect(elements.length).toBeGreaterThan(0)
    const wrapped = (dir: string): readonly string[] =>
      elements.filter(entry => entries.includes(`${dir}/${entry}`))
    expect(wrapped('react')).toEqual(elements)
    expect(wrapped('vue')).toEqual(elements)
    const astro = Object.keys(pkg.exports)
      .filter(key => key.startsWith('./astro/'))
      .map(key => key.slice('./astro/'.length))
      .sort()
    expect(astro).toEqual(elements)
  })

  test('there is no root entry', () => {
    expect(Object.keys(pkg.exports)).not.toContain('.')
  })
})
