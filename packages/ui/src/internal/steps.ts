// The steps of a roll worth showing, shared by the elements and the native
// components. Not a public entry.
import type { RollExpression, RollRecord, RollStep } from '@randsum/roller'
import { MODIFIER_INKS } from './ink'
import type { StepInk } from './ink'

export type { StepInk } from './ink'

/** A step of a roll as its record keeps it: the dice as rolled, each modifier, the arithmetic. */
export type ShownStep = RollStep

/** What was rolled, what changed and what was added, as the roll recorded it. */
export function visibleSteps(record: RollRecord): readonly ShownStep[] {
  return record.steps
}

/** A pool's name in a multi-pool roll. */
export interface PoolName {
  readonly text: string
  /** Whether `text` is notation (shown as code) rather than a label */
  readonly notation: boolean
}

/**
 * What a pool is called in a multi-pool roll: its label when it has one (a
 * game's "Hope" and "Fear" dice, or `[fire]` in notation), else its notation.
 */
export function poolName(record: RollRecord): PoolName {
  return record.label === undefined || record.label === ''
    ? { text: record.notation, notation: true }
    : { text: record.label, notation: false }
}

/** A row of the timeline: the initial roll, then one per modifier step. */
export interface TimelineRow {
  /**
   * The notation that made the row, which is what a row shows: `5d6` for
   * the initial roll, `R{1}`, `!`, `L` or `+2` for a step
   */
  readonly notation: string
  /** What the row did in words, for a hover or a key: `Reroll 1` */
  readonly label: string
  readonly ink: StepInk
  /** The modifier behind a step, such as `drop`; undefined on the initial roll */
  readonly modifier: string | undefined
  /** An arithmetic step's term, such as `+3`; it changes no die */
  readonly math?: string
}

/**
 * Where a die shows on a row: `rolled` on the initial row, `changed` when a
 * step gave it a new value, `trigger` when it set off an explosion, `born` when
 * a step added it, `removed` when a step took it away (its lane ends there).
 */
export interface LaneNode {
  readonly row: number
  readonly value: number
  readonly kind: 'rolled' | 'changed' | 'trigger' | 'born' | 'removed'
  /** What it was before a `changed` node */
  readonly was?: number
  /** A compounding explosion's dice: the die that set it off, then each roll */
  readonly chain?: readonly number[]
  /** The dice its explosion rolled, on a `trigger` node */
  readonly exploded?: readonly number[]
}

/** One die's journey: the rows where something happened to it. */
export interface Lane {
  readonly nodes: readonly LaneNode[]
  /** Its value in the result, or undefined when a step removed it */
  readonly final: number | undefined
  /** Rolled by the explosion of the lane to its left, so an arrow joins them */
  readonly chained: boolean
}

export interface Timeline {
  readonly rows: readonly TimelineRow[]
  readonly lanes: readonly Lane[]
  /**
   * Whether any step changed the dice or added a term such as `+5`, so a
   * Result row is worth showing
   */
  readonly changed: boolean
  /** The pool's total, shown as `= 18` on the Result row; null for word dice, which have none */
  readonly total: number | null
}

interface Building {
  nodes: LaneNode[]
  value: number
  alive: boolean
  chained: boolean
}

/**
 * A step's pool and where each die came from. A record from a roller before
 * these were recorded has only the values it removed and added, so its dice
 * pair up by value and the added ones go at the end.
 */
function placed(
  step: RollStep & { readonly kind: 'rolls' },
  before: readonly number[]
): { readonly pool: readonly number[]; readonly origins: readonly (number | null)[] } {
  const recorded: Partial<Pick<typeof step, 'pool' | 'origins'>> = step
  if (recorded.pool !== undefined && recorded.origins !== undefined) {
    return { pool: recorded.pool, origins: recorded.origins }
  }
  if (before.length === 0) {
    return { pool: step.unchanged, origins: step.unchanged.map(() => null) }
  }
  // Dice changed in place (rerolls, replacements, compounding chains) keep their position
  const changes = [
    ...(step.replacements ?? []),
    ...(step.explosions ?? []).flatMap(c =>
      c.to === undefined ? [] : [{ from: c.from, to: c.to }]
    )
  ]
  const values = [...before]
  const touched = new Set<number>()
  const gone = [...step.removed]
  const fresh = [...step.added]
  const take = (list: number[], value: number): void => {
    const at = list.indexOf(value)
    if (at !== -1) list.splice(at, 1)
  }
  for (const change of changes) {
    const at = values.findIndex((v, i) => v === change.from && !touched.has(i))
    if (at === -1) continue
    touched.add(at)
    values[at] = change.to
    take(gone, change.from)
    take(fresh, change.to)
  }
  const kept = values.flatMap((value, i) => {
    if (touched.has(i)) return [i]
    const at = gone.indexOf(value)
    if (at === -1) return [i]
    gone.splice(at, 1)
    return []
  })
  return {
    pool: [...kept.map(i => values[i] ?? 0), ...fresh],
    origins: [...kept, ...fresh.map(() => null)]
  }
}

/**
 * Follows each die through a roll's steps. Each step records where every die
 * of its pool was before it (`origins`), so a die keeps its lane exactly, even
 * beside dice that show the same number.
 */
export function timeline(record: RollRecord): Timeline {
  const lanes: Building[] = []
  const rows: TimelineRow[] = []
  const state: { current: Building[] } = { current: [] }
  record.steps.forEach((step, row) => {
    const { modifier, notation, description: label } = step
    const ink = MODIFIER_INKS[modifier ?? ''] ?? 'plain'
    if (step.kind === 'arithmetic') {
      rows.push({ notation, label, ink, modifier, math: notation })
      return
    }
    rows.push({ notation, label, ink, modifier })
    if (row === 0) {
      state.current = placed(step, []).pool.map(value => {
        const lane: Building = {
          nodes: [{ row, value, kind: 'rolled' }],
          value,
          alive: true,
          chained: false
        }
        lanes.push(lane)
        return lane
      })
      return
    }
    const before = state.current
    const { pool, origins } = placed(
      step,
      before.map(lane => lane.value)
    )
    const born = (value: number, after: Building | undefined, chained: boolean): Building => {
      const lane: Building = { nodes: [{ row, value, kind: 'born' }], value, alive: true, chained }
      lanes.splice(after === undefined ? lanes.length : lanes.indexOf(after) + 1, 0, lane)
      return lane
    }
    // An explosion's dice join the pool at its end, chain after chain, in the
    // order of the dice that set them off; each is drawn beside its trigger
    const chains = (step.explosions ?? []).filter(c => c.to === undefined)
    const queue: { trigger: Building | undefined; first: boolean }[] = []
    chains.reduce((from, c) => {
      const at = before.findIndex((lane, i) => i >= from && lane.value === c.from)
      const trigger = at === -1 ? undefined : before[at]
      trigger?.nodes.push({ row, value: c.from, kind: 'trigger', exploded: c.rolls })
      c.rolls.forEach((_, k) => queue.push({ trigger, first: k === 0 }))
      return at === -1 ? from : at + 1
    }, 0)
    const compounds = (step.explosions ?? []).filter(c => c.to !== undefined)
    const kept = new Set<number>()
    const last: { lane: Building | undefined } = { lane: undefined }
    state.current = pool.map((value, i) => {
      const at = origins[i]
      const lane = at === null || at === undefined ? undefined : before[at]
      if (at !== null && at !== undefined && lane !== undefined) {
        kept.add(at)
        // Compounding chains come in pool order, one per die that set one off; a
        // penetrating 6 that rolls a 1 stays 6, so a chain is matched, not a change
        const next = compounds[0]
        const chain = next !== undefined && next.from === lane.value && next.to === value
        if (chain) compounds.shift()
        if (chain || lane.value !== value) {
          lane.nodes.push({
            row,
            value,
            kind: 'changed',
            was: lane.value,
            ...(chain ? { chain: [next.from, ...next.rolls] } : {})
          })
          lane.value = value
        }
        return lane
      }
      const source = queue.shift()
      const after = source?.first === false ? last.lane : source?.trigger
      const added = born(
        value,
        after,
        source !== undefined && (source.trigger !== undefined || !source.first)
      )
      last.lane = added
      return added
    })
    before.forEach((lane, i) => {
      if (kept.has(i)) return
      lane.nodes.push({ row, value: lane.value, kind: 'removed' })
      lane.alive = false
    })
  })
  return {
    rows,
    lanes: lanes.map(l => ({
      nodes: l.nodes,
      final: l.alive ? l.value : undefined,
      chained: l.chained
    })),
    // Word dice have no total, so no Result row
    changed:
      record.total !== null &&
      (lanes.some(l => l.nodes.length > 1 || !l.alive) ||
        lanes.some(l => l.nodes[0]?.row !== 0) ||
        rows.some(r => r.math !== undefined)),
    total: record.total
  }
}

/**
 * A line of a roll's workings: how the die expressions' totals combine, where
 * the records alone cannot show it (parentheses, pool groups, dice times dice).
 */
export interface WorkingRow {
  /** The part of the notation this line works out: `(1d8+4)*2`, `{4d6,3d8}K` */
  readonly notation: string
  /** What it does, in words */
  readonly label: string
  /** Its value; a fraction inside a rounding function reads `7/2` */
  readonly value: number | string | null
  /** On a pool group: its members' values, and whether each still counts */
  readonly members?: readonly { readonly value: number; readonly kept: boolean }[]
}

function shown(value: RollExpression['value']): number | string | null {
  return value !== null && typeof value === 'object'
    ? `${value.numerator}/${value.denominator}`
    : value
}

function hasDice(e: RollExpression): boolean {
  switch (e.kind) {
    case 'dice':
      return true
    case 'number':
      return false
    case 'operation':
      return hasDice(e.left) || hasDice(e.right)
    case 'group':
      return true
    default:
      return hasDice(e.operand)
  }
}

/** Whether a tree is more than a signed sum of die expressions, each with its own arithmetic. */
function structured(e: RollExpression): boolean {
  switch (e.kind) {
    case 'dice':
    case 'number':
      return false
    case 'group':
    case 'parenthesis':
      return true
    case 'operation':
      if (e.operator !== '+' && e.operator !== '-' && hasDice(e.left) && hasDice(e.right))
        return true
      return structured(e.left) || structured(e.right)
    default:
      return structured(e.operand)
  }
}

/** Which of a group's members its steps left: each step says where each survivor was. */
function survivors(e: RollExpression & { readonly kind: 'group' }): boolean[] {
  const positions = e.steps.reduce<(number | null)[]>(
    (at, step) => step.origins.map(o => (o === null ? null : (at[o] ?? null))),
    e.initial.map((_, i) => i)
  )
  return e.initial.map((_, i) => positions.includes(i))
}

/**
 * Whether a tree has arithmetic beyond signing its die expressions: a number,
 * a product, a division or a `**`. A roll whose records hold their arithmetic
 * as steps (`4d6L+3`) shows it there; one whose records hold only dice does not.
 */
function arithmetic(e: RollExpression): boolean {
  switch (e.kind) {
    case 'dice':
    case 'number':
      return false
    case 'negate':
      return e.operand.kind !== 'dice' && arithmetic(e.operand)
    case 'operation':
      if (e.operator !== '+' && e.operator !== '-') return true
      if (e.left.kind === 'number' || e.right.kind === 'number') return true
      return arithmetic(e.left) || arithmetic(e.right)
    default:
      return true
  }
}

/**
 * The workings of a roll, or none when its records already show how they
 * reach the total (a sum of die expressions, each with its own `+3` or `*2`).
 */
export function workings(
  records: readonly RollRecord[],
  expressions: readonly RollExpression[]
): readonly WorkingRow[] {
  // An argument's records hold its arithmetic as steps only when all of it fits them
  const keys = (e: RollExpression): string[] => {
    switch (e.kind) {
      case 'dice':
        return [e.key]
      case 'number':
        return []
      case 'operation':
        return [...keys(e.left), ...keys(e.right)]
      case 'group':
        return e.members.flatMap(keys)
      default:
        return keys(e.operand)
    }
  }
  const stepped = (e: RollExpression): boolean => {
    const own = new Set(keys(e))
    return records.some(
      r => own.has(r.parameters.key) && r.steps.some(s => s.kind === 'arithmetic')
    )
  }
  const needed = expressions.filter(e => structured(e) || (!stepped(e) && arithmetic(e)))
  if (needed.length === 0) return []
  const rows: WorkingRow[] = []
  const walk = (e: RollExpression): void => {
    switch (e.kind) {
      case 'dice':
      case 'number':
        return
      case 'parenthesis':
        walk(e.operand)
        return
      case 'operation':
        walk(e.left)
        walk(e.right)
        break
      case 'group': {
        for (const m of e.members) walk(m)
        const kept = survivors(e)
        rows.push({
          notation: e.notation,
          label: [e.description ?? '', ...e.steps.map(s => s.description)].join(', '),
          value: shown(e.value),
          members: e.initial.map((value, i) => ({ value, kept: kept[i] ?? false }))
        })
        return
      }
      default:
        walk(e.operand)
    }
    rows.push({ notation: e.notation, label: e.description ?? e.notation, value: shown(e.value) })
  }
  for (const expression of needed) walk(expression)
  return rows
}
