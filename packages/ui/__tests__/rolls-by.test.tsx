import { describe, expect, test } from 'bun:test'
import { render } from '@testing-library/react'
import { createApp, h, nextTick } from 'vue'
import type { RandsumRollsBy } from '../src/rolls-by'
import {
  RandsumRollsBy as RandsumRollsByElement,
  ROLLS_BY_HREF,
  ROLLS_BY_LABEL
} from '../src/rolls-by'
import { RollsBy } from '../src/react/rolls-by'
import { RollsBy as VueRollsBy } from '../src/vue/rolls-by'

async function mount(set: (el: RandsumRollsBy) => void = () => {}): Promise<RandsumRollsBy> {
  const el = document.createElement('randsum-rolls-by')
  set(el)
  document.body.append(el)
  await el.updateComplete
  return el
}

function part(el: Element, name: string): Element | null {
  return el.shadowRoot?.querySelector(`[part~="${name}"]`) ?? null
}

describe('<randsum-rolls-by>', () => {
  test('links to randsum.dev with the words and the outline mark', async () => {
    const el = await mount()
    const link = part(el, 'link')
    expect(link?.getAttribute('href')).toBe(ROLLS_BY_HREF)
    expect(link?.getAttribute('aria-label')).toBe(ROLLS_BY_LABEL)
    expect(part(el, 'words')).not.toBeNull()
    expect(part(el, 'mark')?.querySelectorAll('circle').length).toBe(6)
    expect(part(el, 'stamp')?.getAttribute('fill')).toBe('currentColor')
  })

  test('opens in the same tab by default, and in a new one with target="_blank" (rel noopener)', async () => {
    const plain = await mount()
    expect(part(plain, 'link')?.hasAttribute('target')).toBe(false)
    expect(part(plain, 'link')?.hasAttribute('rel')).toBe(false)
    const fresh = await mount(e => {
      e.target = '_blank'
    })
    expect(part(fresh, 'link')?.getAttribute('target')).toBe('_blank')
    expect(part(fresh, 'link')?.getAttribute('rel')).toBe('noopener')
  })

  test('mark-only drops the words and squares the stamp', async () => {
    const el = await mount(e => {
      e.markOnly = true
    })
    expect(part(el, 'words')).toBeNull()
    expect(part(el, 'stamp')?.getAttribute('viewBox')).toBe('0 0 100 100')
    expect(part(el, 'link')?.getAttribute('aria-label')).toBe(ROLLS_BY_LABEL)
  })

  test('knockout cuts the pips from a solid die', async () => {
    const el = await mount(e => {
      e.variant = 'knockout'
    })
    expect(part(el, 'mark')?.querySelector('circle')).toBeNull()
    expect(part(el, 'mark')?.querySelector('path')?.getAttribute('fill-rule')).toBe('evenodd')
  })

  test('href overrides the link', async () => {
    const el = await mount(e => {
      e.href = 'https://example.com/'
    })
    expect(part(el, 'link')?.getAttribute('href')).toBe('https://example.com/')
  })
})

describe('wrappers', () => {
  test('React sets the properties', async () => {
    const { container } = render(<RollsBy markOnly variant="knockout" />)
    const el = container.querySelector('randsum-rolls-by')
    await el?.updateComplete
    expect(el?.markOnly).toBe(true)
    expect(el?.variant).toBe('knockout')
  })

  test('Vue sets the properties', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    createApp({ render: () => h(VueRollsBy, { markOnly: true }) }).mount(host)
    await nextTick()
    const el = host.querySelector('randsum-rolls-by')
    await el?.updateComplete
    expect(el?.markOnly).toBe(true)
  })
})

describe('<randsum-rolls-by> upgrading a server-rendered stamp', () => {
  test('gives keyboard focus back to the link it redraws', async () => {
    // An undefined tag stands in for the stamp before its script runs: server
    // markup with a shadow root, its link focused. Defining the tag upgrades it.
    const el = document.createElement('rolls-by-upgrade') as RandsumRollsBy
    const root = el.attachShadow({ mode: 'open' })
    root.innerHTML = `<a href="${ROLLS_BY_HREF}">Rolls by RANDSUM</a>`
    document.body.append(el)
    root.querySelector('a')?.focus()
    expect(root.activeElement).not.toBeNull()
    customElements.define('rolls-by-upgrade', class extends RandsumRollsByElement {})
    await el.updateComplete
    expect(el.shadowRoot?.activeElement?.getAttribute('part')).toBe('link')
  })
})
