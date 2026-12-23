import { describe, expect, test } from 'bun:test'
import { RANDSUM_MODIFIERS } from '../../src/modifiers/definitions'
import { MODIFIER_SCHEMAS } from '../../src/notation/definitions'

// The site's roller/modifiers "Application order" table is the one published
// list of which modifiers run with the pool and which with the total (RDN 6.3),
// so it is pinned to the registry.
const page = new URL('../../../../apps/site/src/content/docs/roller/modifiers.mdx', import.meta.url)
  .pathname
const AFTER_POOL = new Set(['Scale', 'Reinterpret', 'Order'])

describe('site application order table', () => {
  test('lists every registered modifier with the phase it runs in', async () => {
    const text = await Bun.file(page).text()
    const section = text.split('## Application order')[1]?.split('\n## ')[0] ?? ''
    const rows = [...section.matchAll(/^\| .* \| (pool|total) \| `(\w+)` \|$/gm)].map(
      ([, phase, name]) => `${name} ${phase}`
    )
    const phaseOf = (name: string): string => {
      const schema = MODIFIER_SCHEMAS.find(s => s.name === name)
      return AFTER_POOL.has(schema?.category ?? '') ? 'total' : 'pool'
    }
    expect(rows).toEqual(RANDSUM_MODIFIERS.map(mod => `${mod.name} ${phaseOf(mod.name)}`))
  })
})
