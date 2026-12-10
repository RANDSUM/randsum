import { describe, expect, test } from 'bun:test'
import axe from 'axe-core'
import '../src/roller'
import '../src/scope'
import '../src/notation-field'
import '../src/roll-button'
import '../src/status-line'
import '../src/key-pad'
import '../src/preset-list'
import '../src/readout'
import '../src/roll-steps'
import '../src/table-roller'
import '../src/rolls-by'
import '../src/game-card'
import type { RandsumScope } from '../src/scope'

// Every element, after a roll, through axe's structural rules (names, roles,
// ARIA, lists, landmarks). Colour contrast needs a real browser's layout, so
// it is checked against the site gallery instead.
async function violations(
  markup: string,
  act?: (root: HTMLElement) => Promise<void>
): Promise<string[]> {
  const root = document.createElement('main')
  root.innerHTML = markup
  document.body.replaceChildren(root)
  const settle = async (): Promise<void> => {
    for (const el of root.querySelectorAll('*')) {
      if ('updateComplete' in el) await (el as { updateComplete: Promise<unknown> }).updateComplete
    }
  }
  await settle()
  if (act !== undefined) await act(root)
  await settle()
  const result = await axe.run(root, {
    rules: { 'color-contrast': { enabled: false } },
    resultTypes: ['violations']
  })
  return result.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' > ')).join(', ')}`)
}

describe('accessibility', () => {
  for (const size of ['mini', 'compact', 'max']) {
    test(`<randsum-roller size="${size}"> before and after a roll`, async () => {
      expect(
        await violations(`<randsum-roller size="${size}" notation="4d6L"></randsum-roller>`)
      ).toEqual([])
      expect(
        await violations(
          `<randsum-roller size="${size}" notation="4d6R{1}L!"></randsum-roller>`,
          async root => {
            root.querySelector('randsum-roller')?.state.roll()
          }
        )
      ).toEqual([])
    })
  }

  test('every part inside a scope, rolled, side by side', async () => {
    const markup = `<randsum-scope notation="4d6L">
      <randsum-notation-field></randsum-notation-field>
      <randsum-roll-button tip></randsum-roll-button>
      <randsum-status-line show-valid></randsum-status-line>
      <randsum-key-pad></randsum-key-pad>
      <randsum-preset-list presets='[{"label":"Advantage","notation":"2d20H"}]'></randsum-preset-list>
      <randsum-readout></randsum-readout>
      <randsum-readout layout="stacks"></randsum-readout>
      <randsum-roll-steps></randsum-roll-steps>
    </randsum-scope>`
    expect(
      await violations(markup, async root => {
        const scope = root.querySelector<RandsumScope>('randsum-scope')
        scope?.roll()
      })
    ).toEqual([])
  })

  test('<randsum-table-roller> and <randsum-game-card>', async () => {
    const markup = `<randsum-table-roller show-rows rows='{"1-10":{"label":"Low"},"11-20":{"label":"High"}}'></randsum-table-roller>
      <randsum-game-card game="daggerheart" roll='{"total":13,"result":"hope","headline":"13 with Hope"}'></randsum-game-card>
      <randsum-game-card game="blades" roll='{"total":6,"result":"critical"}'></randsum-game-card>`
    expect(
      await violations(markup, async root => {
        root.querySelector('randsum-table-roller')?.roll()
      })
    ).toEqual([])
  })

  test('<randsum-rolls-by>', async () => {
    const markup = `<randsum-rolls-by></randsum-rolls-by>
      <randsum-rolls-by variant="knockout" mark-only href="https://example.com"></randsum-rolls-by>`
    expect(await violations(markup, async () => {})).toEqual([])
  })
})
