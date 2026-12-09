import { describe, expect, test } from 'bun:test'
import { act, render } from '@testing-library/react'
import { createApp, h, nextTick } from 'vue'
import type { RandsumTableRoller, TableRollerResult } from '../src/table-roller'
import { defaultRowText } from '../src/table-roller'
import { TableRoller } from '../src/react/table-roller'
import { TableRoller as VueTableRoller } from '../src/vue/table-roller'

const ROWS = {
  '1-10': { label: 'Low', value: 'It goes badly.' },
  '11-19': { label: 'Mid', value: 'It works.' },
  '20': 'Top'
}

/** A randomFn that lands each d20 on these faces, in order. */
function faces(...values: number[]): () => number {
  const queue = [...values]
  return () => ((queue.shift() ?? 1) - 0.5) / 20
}

async function mount(set: (el: RandsumTableRoller) => void): Promise<RandsumTableRoller> {
  const el = document.createElement('randsum-table-roller')
  set(el)
  document.body.append(el)
  await el.updateComplete
  return el
}

function part(el: RandsumTableRoller, name: string): Element | null {
  return el.shadowRoot?.querySelector(`[part~="${name}"]`) ?? null
}

describe('<randsum-table-roller>', () => {
  test('rolls the table, shows the row and fires randsum-table-roll', async () => {
    const el = await mount(e => {
      e.rows = ROWS
      e.randomFn = faces(14)
    })
    const seen: TableRollerResult[] = []
    el.addEventListener('randsum-table-roll', event => seen.push(event.detail))
    ;(part(el, 'button') as HTMLButtonElement).click()
    await el.updateComplete
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({ kind: 'row', total: 14, key: '11-19' })
    expect(part(el, 'total')?.textContent).toBe('14')
    expect(part(el, 'label')?.textContent).toBe('Mid')
    expect(part(el, 'value')?.textContent).toBe('It works.')
  })

  test('ships no look: only a block host and parts to style', async () => {
    const el = await mount(e => {
      e.rows = ROWS
    })
    const sheets = (el.shadowRoot?.adoptedStyleSheets ?? []).flatMap(s => [...s.cssRules])
    const css = sheets.map(rule => rule.cssText).join(' ')
    expect(css).not.toContain('color')
    expect(css).not.toContain('font')
    expect(part(el, 'button')?.textContent?.trim()).toBe('Roll')
  })

  test('lists the rows and marks the one it landed on', async () => {
    const el = await mount(e => {
      e.rows = ROWS
      e.showRows = true
      e.randomFn = faces(20)
    })
    el.roll()
    await el.updateComplete
    const active = part(el, 'active')
    expect(active?.getAttribute('aria-current')).toBe('true')
    expect(active?.querySelector('[part="key"]')?.textContent).toBe('20')
    expect(el.shadowRoot?.querySelectorAll('[part~="row"]')).toHaveLength(3)
  })

  test('lists rows in table order and leaves out keys that are not totals', async () => {
    const el = await mount(e => {
      e.rows = { '20': 'Top', '1-10': 'Low', type: 'metadata', '11-19': 'Mid' }
      e.showRows = true
    })
    const keys = [...(el.shadowRoot?.querySelectorAll('[part~="key"]') ?? [])].map(
      k => k.textContent
    )
    expect(keys).toEqual(['1-10', '11-19', '20'])
  })

  test('rolls a column, then a row in it', async () => {
    const el = await mount(e => {
      e.columns = { '1-10': { '1-20': 'A' }, '11-20': { '1-10': 'B', '11-20': 'C' } }
      e.randomFn = faces(15, 3)
    })
    const result = el.roll()
    await el.updateComplete
    expect(result).toMatchObject({ kind: 'row', row: 'B' })
    expect(part(el, 'total')?.textContent).toBe('15 · 3')
    expect(part(el, 'label')?.textContent).toBe('B')
  })

  test('a total with no row says so', async () => {
    const el = await mount(e => {
      e.rows = { '1-5': 'Low' }
      e.randomFn = faces(9)
    })
    el.roll()
    await el.updateComplete
    expect(part(el, 'none')?.textContent).toBe('No row')
  })

  test('disabled without a table, and roll() does nothing', async () => {
    const el = await mount(() => undefined)
    expect((part(el, 'button') as HTMLButtonElement).disabled).toBe(true)
    expect(el.roll()).toBeUndefined()
  })

  test('shows a roll made elsewhere, read through rowText', async () => {
    const el = await mount(e => {
      e.rows = ROWS
      e.rowText = row => ({ label: `Row: ${String(defaultRowText(row).label)}` })
    })
    el.result = { kind: 'row', total: 3, dice: [3], key: '1-10', row: ROWS['1-10'], rolls: [] }
    await el.updateComplete
    expect(part(el, 'label')?.textContent).toBe('Row: Low')
  })
})

describe('defaultRowText', () => {
  test('reads label/value rows and plain strings', () => {
    expect(defaultRowText({ label: 'A', value: 'b' })).toEqual({ label: 'A', value: 'b' })
    expect(defaultRowText('Top')).toEqual({ label: 'Top' })
    expect(defaultRowText(7)).toEqual({})
  })
})

describe('wrappers', () => {
  test('React <TableRoller> passes rows, children and onRoll', async () => {
    const seen: TableRollerResult[] = []
    const { container } = render(
      <TableRoller rows={ROWS} randomFn={faces(2)} onRoll={result => seen.push(result)}>
        Roll the table
      </TableRoller>
    )
    const el = container.querySelector('randsum-table-roller') as RandsumTableRoller
    await act(async () => {
      await el.updateComplete
    })
    expect(el.textContent).toBe('Roll the table')
    await act(async () => {
      el.roll()
    })
    expect(seen[0]).toMatchObject({ key: '1-10' })
  })

  test('Vue <TableRoller> emits roll', async () => {
    const seen: TableRollerResult[] = []
    const root = document.createElement('div')
    document.body.append(root)
    createApp({
      render: () =>
        h(VueTableRoller, {
          rows: ROWS,
          randomFn: faces(20),
          onRoll: (result: TableRollerResult) => seen.push(result)
        })
    }).mount(root)
    await nextTick()
    const el = root.querySelector('randsum-table-roller') as RandsumTableRoller
    await el.updateComplete
    el.roll()
    expect(seen[0]).toMatchObject({ key: '20' })
  })
})
