import { describe, expect, test } from 'bun:test'
import { render } from '@testing-library/react'
import { roll as daggerheart } from '@randsum/games/daggerheart'
import { createApp, h, nextTick } from 'vue'
import type { RandsumGameCard } from '../src/game-card'
import '../src/game-card'
import { GameCard } from '../src/react/game-card'
import { GameCard as VueGameCard } from '../src/vue/game-card'

const ROLL = {
  total: 13,
  result: 'hope',
  headline: '13 with Hope',
  effects: { hope: 1, stress: 0 }
}

async function mount(set: (el: RandsumGameCard) => void): Promise<RandsumGameCard> {
  const el = document.createElement('randsum-game-card')
  set(el)
  document.body.append(el)
  await el.updateComplete
  return el
}

const text = (el: Element, selector: string): string | null | undefined =>
  el.shadowRoot?.querySelector(selector)?.textContent?.trim()

describe('<randsum-game-card>', () => {
  test('shows the total, the game and what the roll says and changes', async () => {
    const el = await mount(e => {
      e.game = 'daggerheart'
      e.roll = ROLL
    })
    expect(text(el, '.rsui-total')).toBe('13')
    expect(text(el, '.rsui-result-desc')).toBe('Daggerheart: 13 with Hope · +1 Hope')
  })

  test('renders nothing until it has a game and a roll', async () => {
    const el = await mount(e => {
      e.game = 'daggerheart'
    })
    expect(el.shadowRoot?.querySelector('.rsui-readout')).toBeNull()
  })

  test('draws the steps of a real game roll', async () => {
    const result = daggerheart({ modifier: 2 })
    const el = await mount(e => {
      e.game = 'daggerheart'
      e.roll = result
    })
    expect(text(el, '.rsui-total')).toBe(String(result.total))
    expect(el.shadowRoot?.querySelectorAll('.rsui-readout').length).toBe(1)
  })

  test('React and Vue pass the roll through', async () => {
    const { container } = render(<GameCard game="blades" roll={{ total: 6, result: 'critical' }} />)
    const reactEl = container.querySelector('randsum-game-card')
    if (reactEl === null) throw new Error('no element')
    await reactEl.updateComplete
    expect(text(reactEl, '.rsui-result-desc')).toBe('Blades in the Dark: Critical')

    const host = document.createElement('div')
    document.body.append(host)
    createApp({
      render: () => h(VueGameCard, { game: 'pbta', roll: { total: 7, result: 'weak_hit' } })
    }).mount(host)
    await nextTick()
    const vueEl = host.querySelector('randsum-game-card')
    if (vueEl === null) throw new Error('no element')
    await vueEl.updateComplete
    expect(text(vueEl, '.rsui-result-desc')).toBe('Powered by the Apocalypse: Weak hit')
  })
})

describe('Scope wrappers', () => {
  test('React <Scope> shares one roller with the parts inside and reports changes', async () => {
    const { Scope } = await import('../src/react/scope')
    const { StatusLine } = await import('../src/react/status-line')
    const { container, rerender } = render(
      <Scope notation="4d6L">
        <StatusLine showValid />
      </Scope>
    )
    const scope = container.querySelector('randsum-scope')
    const line = container.querySelector('randsum-status-line')
    if (scope === null || line === null) throw new Error('no elements')
    await line.updateComplete
    expect(scope.notation).toBe('4d6L')
    expect(line.shadowRoot?.textContent).toContain('Drop the lowest die')
    scope.notation = '2d6'
    rerender(
      <Scope notation="4d6L">
        <StatusLine showValid />
      </Scope>
    )
    // an unchanged prop never undoes what the user typed
    expect(scope.notation).toBe('2d6')
  })

  test('Vue <Scope> passes its notation and slot through', async () => {
    const { Scope } = await import('../src/vue/scope')
    const host = document.createElement('div')
    document.body.append(host)
    createApp({
      render: () => h(Scope, { notation: '3d8' }, { default: () => [h('randsum-status-line')] })
    }).mount(host)
    await nextTick()
    const scope = host.querySelector('randsum-scope')
    expect(scope?.notation).toBe('3d8')
    expect(host.querySelector('randsum-scope randsum-status-line')).not.toBeNull()
  })
})
