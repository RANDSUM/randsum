// Every rule RDN sets on notation that the grammar cannot carry (Appendix F, P5
// to P9), checked once, after parsing and before any die is rolled (Section 9.5).
// Each message cites the section that sets the rule.
import type {
  Condition,
  DiceNode,
  DieCore,
  Expression,
  GroupNode,
  Modifier,
  ModifierType,
  Notation
} from './ast'
import { reject } from './reject'

/** The reference implementation's limits (Section 11.5). */
export const LIMITS: {
  readonly quantity: number
  readonly sides: number
  readonly repeat: number
  readonly dice: number
} = {
  quantity: 10_000,
  sides: 1_000_000,
  repeat: 1000,
  /** Dice across every die expression and every evaluation of a repeat. */
  dice: 1_000_000
}

const TOTAL_PHASE: ReadonlySet<ModifierType> = new Set([
  'count',
  'subtractFailures',
  'deductFailures',
  'margin',
  'marginBelow',
  'sort'
])
const COUNT_FAMILY: ReadonlySet<ModifierType> = new Set([
  'count',
  'subtractFailures',
  'deductFailures'
])
const MAX_TRIGGERED: ReadonlySet<ModifierType> = new Set([
  'explode',
  'explodeOnce',
  'explodeLimit',
  'compound',
  'penetrate'
])

/** Which modifier a node is for the repeat rules (P6): one key, one modifier. */
function repeatKey(m: Modifier): string {
  if (COUNT_FAMILY.has(m.type)) return 'count'
  return m.type
}

/** Which modifier a node is for split repeats: Drop, conditional Drop and Keep Middle are one. */
function splitKey(m: Modifier): string {
  return m.type === 'dropWhere' || m.type === 'keepMiddle' ? 'drop' : repeatKey(m)
}

export function isTotalPhase(m: Modifier): boolean {
  return TOTAL_PHASE.has(m.type)
}

function fail(notation: string, m: Modifier, reason: string): never {
  return reject(notation, reason, m.span)
}

/** The faces a die can show, or undefined for one too large to list. */
function facesOf(core: DieCore): readonly (number | string)[] | undefined {
  if (core.type === 'faces') return core.faces
  if (core.sides > 100_000) return undefined
  return Array.from({ length: core.sides }, (_, i) => i + 1)
}

export function checkDiceNode(
  notation: string,
  core: DieCore,
  modifiers: readonly Modifier[]
): void {
  if (core.quantity > LIMITS.quantity) {
    reject(notation, `A die expression rolls at most ${LIMITS.quantity} dice (Section 9.4)`)
  }
  if (core.type !== 'faces' && core.sides > LIMITS.sides) {
    reject(notation, `A die has at most ${LIMITS.sides} sides (Section 9.4)`)
  }
  for (const m of modifiers) checkOnDie(notation, core, m)
  checkRepeats(notation, modifiers)
  checkOrder(notation, modifiers)
  checkQuantities(notation, core, modifiers)
}

function checkOnDie(notation: string, core: DieCore, m: Modifier): void {
  if (core.type === 'geometric' && m.type !== 'margin' && m.type !== 'marginBelow') {
    fail(notation, m, `A geometric die takes only Scale modifiers, not "${m.text}" (Section 4.3)`)
  }
  if (core.type === 'faces') {
    if (core.faces.some(face => typeof face === 'string')) {
      fail(
        notation,
        m,
        `A die with string faces takes no modifiers here: "${m.text}" (Section 4.2)`
      )
    }
    const unconditioned =
      (MAX_TRIGGERED.has(m.type) && !('conditions' in m && m.conditions !== undefined)) ||
      m.type === 'explodeSequence' ||
      m.type === 'wild'
    if (unconditioned) {
      fail(
        notation,
        m,
        `"${m.text}" triggers on the highest face, which a die without faces 1 to N does not define; give it a condition (Section 4.6)`
      )
    }
  }
  if (m.type === 'reroll') {
    const faces = facesOf(core)
    for (const c of m.conditions) {
      if (c.op === '=' && faces !== undefined && !faces.includes(c.value)) {
        fail(
          notation,
          m,
          `${c.value} is not a face of the die, so Reroll cannot match it (Section 6.5.2)`
        )
      }
    }
  }
  if (m.type === 'count') checkCount(notation, m, m.conditions)
}

/**
 * A Count with both upper and lower conditions counts successes less failures
 * (deduct mode), and no value may be both (Section 6.6.2).
 */
function checkCount(notation: string, m: Modifier, conditions: readonly Condition[]): void {
  const lower = conditions.filter(c => c.op === '<' || c.op === '<=')
  const upper = conditions.filter(c => c.op === '>' || c.op === '>=')
  if (lower.length === 0 || upper.length === 0) return
  const highestFailure = Math.max(...lower.map(c => (c.op === '<' ? c.value - 1 : c.value)))
  const lowestSuccess = Math.min(
    ...conditions
      .filter(c => c.op !== '<' && c.op !== '<=')
      .map(c => (c.op === '>' ? c.value + 1 : c.value))
  )
  if (highestFailure >= lowestSuccess) {
    fail(
      notation,
      m,
      `"${m.text}" counts ${lowestSuccess} as both a success and a failure (Section 6.6.2)`
    )
  }
}

/** Repeated modifiers (Section 6.9, P5, P6). */
function checkRepeats(notation: string, modifiers: readonly Modifier[]): void {
  modifiers.forEach((m, j) => {
    const earlier = modifiers.slice(0, j).find(e => repeatKey(e) === repeatKey(m))
    if (earlier === undefined) return
    if (repeatKey(m) === 'count') {
      fail(
        notation,
        m,
        'A die expression takes at most one Count-family modifier (Section 6.9, P5)'
      )
    }
    const adds = m.type === 'drop' || m.type === 'margin'
    const sameFlag = m.flag !== undefined && m.flag === earlier.flag
    if (!adds && !sameFlag) {
      fail(notation, m, `"${m.text}" sets a value already set by "${earlier.text}" (Section 6.9)`)
    }
  })
  // Split repeats: nothing of the same phase between a modifier's repeats.
  modifiers.forEach((m, j) => {
    if (m.type === 'sort') return
    const i = modifiers.findIndex(e => splitKey(e) === splitKey(m))
    const between = modifiers
      .slice(i + 1, j)
      .find(
        e => e.type !== 'sort' && splitKey(e) !== splitKey(m) && isTotalPhase(e) === isTotalPhase(m)
      )
    if (between !== undefined) {
      fail(
        notation,
        m,
        `"${m.text}" repeats a modifier with "${between.text}" between them, so they cannot merge (Section 6.9)`
      )
    }
  })
}

/** The order rules of written order (Sections 6.5.4, 6.5.10, 6.9). */
function checkOrder(notation: string, modifiers: readonly Modifier[]): void {
  modifiers.forEach((m, j) => {
    const before = modifiers.slice(0, j)
    if (COUNT_FAMILY.has(m.type)) {
      const margin = before.find(e => e.type === 'margin' || e.type === 'marginBelow')
      if (margin !== undefined) {
        fail(notation, m, `"${margin.text}" before a Count would be lost (Section 6.9)`)
      }
    }
    if (m.type === 'dropWhere' && before.some(e => e.type === 'drop' || e.type === 'keepMiddle')) {
      fail(notation, m, 'A conditional Drop is written before L, H and Keep Middle (Section 6.5.4)')
    }
    if (
      m.type === 'wild' &&
      before.some(e => ['drop', 'dropWhere', 'keep', 'keepMiddle'].includes(e.type))
    ) {
      fail(notation, m, 'Wild Die is written before any Drop or Keep (Section 6.9)')
    }
  })
  const keeps = modifiers.filter(m => m.type === 'keep')
  if (new Set(keeps.map(m => (m.type === 'keep' ? m.end : ''))).size > 1) {
    reject(notation, 'Keep highest and Keep lowest cannot be combined (Section 6.9)')
  }
}

/** Drop, Keep and Unique against the quantity (Sections 6.5.3 to 6.5.5, 6.7.1). */
function checkQuantities(notation: string, core: DieCore, modifiers: readonly Modifier[]): void {
  const dropped = (list: readonly Modifier[]): number =>
    list.reduce(
      (n, m) => n + (m.type === 'drop' ? m.count : m.type === 'keepMiddle' ? 2 * m.count : 0),
      0
    )
  for (const m of modifiers) {
    if (m.type === 'keep' && m.count > core.quantity) {
      fail(
        notation,
        m,
        `"${m.text}" keeps more dice than the ${core.quantity} rolled (Section 6.7.1)`
      )
    }
  }
  const lastPositional = modifiers.findLast(m => m.type === 'drop' || m.type === 'keepMiddle')
  if (lastPositional !== undefined && dropped(modifiers) >= core.quantity) {
    fail(
      notation,
      lastPositional,
      `Dropping ${dropped(modifiers)} of ${core.quantity} dice leaves none (Section 6.5.4)`
    )
  }
  modifiers.forEach((m, i) => {
    if (m.type !== 'keep') return
    const after = dropped(modifiers.slice(i + 1))
    if (after > 0 && after >= m.count) {
      fail(
        notation,
        m,
        `The drops after "${m.text}" leave none of the dice it keeps (Section 6.5.4)`
      )
    }
  })
  const unique = modifiers.find(m => m.type === 'unique')
  if (unique?.type === 'unique') {
    const faces = facesOf(core)
    const distinct = faces === undefined ? Number.POSITIVE_INFINITY : new Set(faces).size
    const exempt = faces !== undefined && unique.except.some(v => faces.includes(v))
    if (core.quantity > distinct && !exempt) {
      fail(
        notation,
        unique,
        `${core.quantity} dice cannot all differ on a die of ${distinct} faces (Section 6.5.3)`
      )
    }
  }
}

/** Unique, Wild Die and the other flags merge: written twice, they run once (Section 6.9). */
export function mergeFlags(modifiers: readonly Modifier[]): Modifier[] {
  return modifiers.filter(
    (m, i) => m.flag === undefined || !modifiers.slice(0, i).some(e => e.flag === m.flag)
  )
}

/** A pool group's modifiers (Section 8.10). */
export function checkGroupNode(notation: string, node: GroupNode): void {
  const members = node.members.length
  node.modifiers.forEach((m, i) => {
    if ((m.type === 'keep' || m.type === 'drop') && (m.count < 1 || m.count > members)) {
      fail(notation, m, `"${m.text}" names more than the group's ${members} members (Section 8.10)`)
    }
    if (m.type === 'count') {
      if (i !== node.modifiers.length - 1) {
        fail(notation, m, "Nothing may follow a pool group's count (Section 8.10)")
      }
      checkCount(notation, m, m.conditions)
    }
  })
  checkRepeats(notation, node.modifiers)
  checkOrder(notation, node.modifiers)
  // Members are a group's dice: Drop and Keep may not remove them all (Section 6.5.4).
  checkQuantities(
    notation,
    { type: 'numbered', quantity: members, sides: 0, draw: false },
    node.modifiers
  )
}

function* walk(expression: Expression): Generator<Expression> {
  yield expression
  switch (expression.type) {
    case 'unary':
      yield* walk(expression.operand)
      return
    case 'binary':
      yield* walk(expression.left)
      yield* walk(expression.right)
      return
    case 'multiplyTotal':
      yield* walk(expression.operand)
      return
    case 'paren':
      yield* walk(expression.inner)
      return
    case 'group':
      for (const member of expression.members) yield* walk(member)
      return
    default:
      return
  }
}

export function diceOf(expression: Expression): DiceNode[] {
  return [...walk(expression)].filter((e): e is DiceNode => e.type === 'dice')
}

/** Rules on the notation as a whole (Sections 8.7, 9.4). */
export function checkNotation(parsed: Notation): void {
  const { source, expression, repeat } = parsed
  const dice = diceOf(expression)
  if (dice.length === 0) reject(source, 'A notation holds at least one die (Section 8.7)')
  const strings = dice.find(
    d => d.core.type === 'faces' && d.core.faces.some(f => typeof f === 'string')
  )
  if (strings !== undefined && (expression !== strings || repeat > 1)) {
    reject(source, 'String faces have no total, so nothing else may join them (Section 8.7)')
  }
  if (repeat > LIMITS.repeat) {
    reject(source, `A notation repeats at most ${LIMITS.repeat} times (Section 9.4)`)
  }
  const total = dice.reduce((n, d) => n + d.core.quantity, 0) * repeat
  if (total > LIMITS.dice) {
    reject(source, `The notation rolls more than ${LIMITS.dice} dice (Section 9.4)`)
  }
}
