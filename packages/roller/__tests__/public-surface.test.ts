/**
 * The names `@randsum/roller` and its subpaths export, held to a snapshot: a name
 * added or dropped shows up in review instead of slipping into a release. After
 * a deliberate change, run `bun test --update-snapshots` on this file. Types are
 * erased, so only functions, classes and constants are listed.
 */
import { describe, expect, test } from 'bun:test'
import manifest from '../package.json'

const entries = Object.entries(manifest.exports).flatMap(([subpath, target]) =>
  typeof target === 'string' ? [] : [{ subpath, file: target.default }]
)

/** The source a dist file is built from: `./dist/roll/index.js` is `../src/roll/index`. */
const sourceOf = (file: string): string =>
  file.replace(/^\.\/dist\//, '../src/').replace(/\.js$/, '')

describe('public surface', () => {
  test.each(entries)('$subpath', async ({ file }) => {
    const module: object = await import(sourceOf(file))
    expect(Object.keys(module).sort()).toMatchSnapshot()
  })
})
