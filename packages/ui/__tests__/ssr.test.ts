import { describe, expect, test } from 'bun:test'
import '../src/roller'
import { elementMarkup, renderElement, renderToString } from '../src/ssr'

describe('server rendering', () => {
  test('fills each element’s shadow root with declarative Shadow DOM', async () => {
    const out = await renderToString(
      `<randsum-roller size="mini" notation="4d6L" presets='[{"label":"Adv","notation":"2d20H"}]'></randsum-roller>`
    )
    expect(out).toContain('shadowrootmode="open"')
    expect(out).toContain('class="rsui rsui-mini"')
    expect(out).toContain('value="4d6L"')
    expect(out).toContain('Roll 4 6-sided dice, Drop lowest')
  })

  test('renders parts inside a scope from the scope’s notation', async () => {
    const out = await renderToString(
      '<randsum-roller size="compact" notation="2d6+1"></randsum-roller>'
    )
    expect(out).toContain('rsui-compact')
    expect(out).toContain('value="2d6+1"')
  })
})

describe('elementMarkup and renderElement', () => {
  test('write properties as attributes: kebab names, JSON for data, bare true, no false', () => {
    expect(
      elementMarkup('randsum-table-roller', {
        showRows: true,
        disabled: false,
        sides: 6,
        label: 'Say "hi"',
        rows: { '1-6': 'Any' },
        columns: undefined
      })
    ).toBe(
      `<randsum-table-roller show-rows sides="6" label="Say &quot;hi&quot;" rows="{&quot;1-6&quot;:&quot;Any&quot;}"></randsum-table-roller>`
    )
  })

  test('render a game card and a table roller from JSON attributes on the server', async () => {
    const card = await renderElement('randsum-game-card', {
      game: 'daggerheart',
      roll: { total: 13, result: 'hope', headline: '13 with Hope' }
    })
    expect(card).toContain('Daggerheart: 13 with Hope')
    const table = await renderElement('randsum-table-roller', {
      rows: { '20': 'Top', '1-19': 'Rest' },
      showRows: true
    })
    expect(table.indexOf('1-19')).toBeLessThan(table.indexOf('>20<'))
  })
})

describe('upgrading a server-rendered element', () => {
  test('replaces the declarative shadow root instead of appending to it', async () => {
    const el = document.createElement('randsum-roller')
    const stale = el.attachShadow({ mode: 'open' })
    stale.innerHTML = '<div class="server-copy">server</div>'
    el.setAttribute('notation', '1d6')
    document.body.append(el)
    await el.updateComplete
    expect(el.shadowRoot?.querySelector('.server-copy')).toBeNull()
    expect(el.shadowRoot?.querySelectorAll('.rsui-compact')).toHaveLength(1)
  })
})

describe('the @srdtown/ui extension', () => {
  test('renders the kit’s footer with the Rolls by RANDSUM stamp in one call', async () => {
    const out = await renderToString(
      '<st-footer><a href="/about/">About</a><randsum-rolls-by slot="stamps"></randsum-rolls-by></st-footer>'
    )
    expect(out).toContain('st-jrvs-works-stamp')
    expect(out).toContain('aria-label="Rolls by RANDSUM"')
  })
})
