// The Lanes layout of <randsum-roll-steps> as monospace text, for places with
// no canvas: a Discord code block, a terminal, a plain-text log. Headless: no
// Lit, no DOM.
//
//   5d6   1  2  3  1  1
//   R{1}  4  ╎  │  3  6
//   !     │  ╎  │  │  6→ 6→ 5
//   L     │  2  │  │  │  │  │
//   +2    │     │  │  │  │  │  +2
//   ─────────────────────────────
//   = 29  4     3  3  6  6  5  +2
//
// The model is timeline(), the one the elements draw, so text and page never
// disagree about which die went where. No colour: structure carries meaning.
// A removed die's line is dashed (╎) down to the step that took it; an
// explosion's dice are joined by plain arrows.
import type { RollExpression, RollRecord } from '@randsum/roller'
import { timeline, workings } from './internal/steps'
import type { Lane } from './internal/steps'

export interface LanesTextOptions {
  /**
   * The widest block drawn, gutter included. Past it a phone wraps the block
   * and the columns fall apart, so `lanesText` returns `undefined`. Default 30.
   */
  readonly maxWidth?: number
}

export interface LanesText {
  /** The block's lines, each row labelled by the notation that made it, ending `= 29`. */
  readonly lines: readonly string[]
  /** Each step's notation and its words, for a key under the block: `R{1}` Reroll 1. */
  readonly key: readonly { readonly notation: string; readonly label: string }[]
}

const LINE = '│'
const REMOVED_LINE = '╎'
const RULE = '─'
const GAP = '  '
const ARROW = '→ '

/** What a lane shows on one row: a die, a line, or nothing. */
function laneCell(lane: Lane, row: number): string | undefined {
  const node = lane.nodes.find(n => n.row === row)
  if (node !== undefined) return String(node.value)
  const first = lane.nodes[0]
  const last = lane.nodes.at(-1)
  if (first === undefined || last === undefined || row < first.row) return undefined
  if (lane.final !== undefined) return LINE
  return row < last.row ? REMOVED_LINE : undefined
}

/** Whether an arrow joins this lane to the one on its left on this row. */
function arrives(lane: Lane, row: number): boolean {
  return lane.chained && lane.nodes[0]?.row === row
}

/**
 * One pool's lanes as lines of monospace text, or `undefined` when there is
 * nothing to draw or the block would be wider than `maxWidth`.
 */
export function lanesText(record: RollRecord, options?: LanesTextOptions): LanesText | undefined {
  const maxWidth = options?.maxWidth ?? 30
  const { rows, lanes, changed, total } = timeline(record)
  if (lanes.length === 0 && rows.every(r => r.math === undefined)) return undefined

  const width = Math.max(1, ...lanes.flatMap(l => l.nodes.map(n => String(n.value).length)))
  const terms = rows.flatMap((r, row) => (r.math === undefined ? [] : [{ row, math: r.math }]))
  const lastRow = rows.length

  // A static term such as `+5` is its own lane: shown on its step, carried
  // down by a line, and repeated in the total row.
  const termCell = (term: { row: number; math: string }, row: number): string =>
    row === term.row || row === lastRow ? term.math : row > term.row ? LINE : ''

  const line = (row: number, cell: (lane: Lane) => string | undefined): string => {
    const dice = lanes
      .map((lane, i) => {
        const text = (cell(lane) ?? '').padStart(width)
        if (i === 0) return text
        return (arrives(lane, row) ? ARROW : GAP) + text
      })
      .join('')
    const extra = terms.map(t => termCell(t, row).padStart(t.math.length)).join(GAP)
    return dice.length > 0 && extra.length > 0 ? `${dice}  ${extra}` : dice + extra
  }

  // A roll nothing changed is just its dice: rows of bare lines say nothing.
  const shown = changed ? rows : rows.slice(0, 1)
  const grid = shown.map((_, row) => line(row, lane => laneCell(lane, row)))
  const result = changed ? line(lastRow, lane => lane.final?.toString()) : undefined
  const labels = [...shown.map(r => r.notation), ...(changed ? [`= ${total}`] : [])]
  const gutterWidth = Math.max(...labels.map(l => l.length)) + GAP.length
  const lines = [...grid, ...(result === undefined ? [] : [result])].map((text, row) =>
    `${(labels[row] ?? '').padEnd(gutterWidth)}${text}`.trimEnd()
  )
  const blockWidth = Math.max(...lines.map(l => l.length))
  if (blockWidth > maxWidth) return undefined

  const key = (changed ? rows.slice(1) : []).map(r => ({ notation: r.notation, label: r.label }))
  const body =
    result === undefined
      ? lines
      : [...lines.slice(0, -1), RULE.repeat(blockWidth), ...lines.slice(-1)]
  return { lines: body, key }
}

/**
 * How a roll's pools reach its total, as monospace lines, where the lanes
 * alone cannot show it (parentheses, pool groups, dice times dice), or
 * `undefined` when they can. A pool group's dropped member is in brackets:
 *
 *   1d8+4      = 10
 *   (1d8+4)*2  = 20
 *   {4d6,3d8}K  16 [13]  = 16
 */
export function workingsText(
  records: readonly RollRecord[],
  expressions: readonly RollExpression[]
): readonly string[] | undefined {
  const rows = workings(records, expressions)
  if (rows.length === 0) return undefined
  const gutter = Math.max(...rows.map(r => r.notation.length)) + GAP.length
  return rows.map(row => {
    const members = (row.members ?? []).map(m => (m.kept ? String(m.value) : `[${m.value}]`))
    const dice = members.length > 0 ? `${members.join(' ')}${GAP}` : ''
    return `${row.notation.padEnd(gutter)}${dice}= ${row.value ?? ''}`
  })
}
