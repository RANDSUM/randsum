// Arithmetic over die expressions (RDN 0.11.0, Sections 8.7 and 8.10).
//
// A notation is an arithmetic expression whose operands are die expressions,
// numbers, parenthesized expressions and pool groups. `*`, `//` and `%` bind
// tighter than `+` and `-`; `**N` multiplies everything written before it in its
// expression. The lexer reads `+3`, `*2` and the like as one lexeme each (the
// arithmetic modifiers), and an operator before a die, a parenthesis, a brace or
// whitespace as an `operator` lexeme; this module reads both as operators.
//
// Most notation is a sum of die expressions, each with a chain of numbers
// (`1d20+5`, `2d6*2+3`, `1d20-1d6+3`). `simplify` folds such a notation back
// into die expressions that carry their own arithmetic, so every record of the
// roll reads as before. The rest (parentheses, pool groups, a die times a die)
// keeps the tree, which `evaluateExpression` computes from the die totals.

import type { Lexeme } from './scan'

export type Operator = '+' | '-' | '*' | '//' | '%'

/** A die expression: its head and the modifiers and annotation bound to it. */
export interface DieUnit {
  readonly head: Lexeme
  /** Modifier and annotation lexemes, arithmetic excluded. */
  readonly bound: readonly Lexeme[]
}

/** A pool group's modifier: Keep, Drop or Count, over its members' totals. */
export type GroupModifier =
  | { readonly kind: 'keep'; readonly which: 'highest' | 'lowest'; readonly count: number }
  | { readonly kind: 'drop'; readonly which: 'highest' | 'lowest'; readonly count: number }
  | { readonly kind: 'count'; readonly matches: (total: number) => boolean }

export type ExprNode =
  | { readonly type: 'number'; readonly value: number }
  | { readonly type: 'die'; readonly index: number }
  | { readonly type: 'negate'; readonly operand: ExprNode }
  | {
      readonly type: 'binary'
      readonly op: Operator
      readonly left: ExprNode
      readonly right: ExprNode
    }
  /** `**N`: everything written before it, times N. */
  | { readonly type: 'scale'; readonly operand: ExprNode; readonly factor: number }
  | { readonly type: 'paren'; readonly operand: ExprNode }
  | {
      readonly type: 'group'
      readonly members: readonly ExprNode[]
      readonly modifiers: readonly GroupModifier[]
    }

export interface ExpressionError {
  readonly message: string
  readonly position: number
}

type Item =
  | { readonly t: 'die'; readonly index: number; readonly at: number }
  | { readonly t: 'num'; readonly value: number; readonly at: number }
  | { readonly t: 'op'; readonly op: Operator | '**'; readonly at: number }
  | { readonly t: '(' | ')' | '{' | '}' | ','; readonly at: number }
  | { readonly t: 'gmod'; readonly lexeme: Lexeme; readonly at: number }
  | { readonly t: 'stray'; readonly lexeme: Lexeme; readonly at: number }

/** An arithmetic modifier lexeme (`+3`, `-3`, `*2`, `//2`, `%2`, `**2`): Scale, not a margin. */
export function isArithmetic(lexeme: Lexeme): boolean {
  return lexeme.role === 'modifier' && lexeme.category === 'Scale' && !/^ms/i.test(lexeme.text)
}

const ARITHMETIC_TEXT = /^(\*\*|\*|\/\/|%|\+|-)(\d+)$/

/**
 * The items of a notation's lexemes (whitespace removed, Foundry spellings
 * resolved), and its die expressions in written order.
 */
function itemize(lexemes: readonly Lexeme[]): {
  readonly items: readonly Item[]
  readonly dice: readonly DieUnit[]
} {
  const items: Item[] = []
  const dice: { head: Lexeme; bound: Lexeme[] }[] = []
  // What the modifiers that follow attach to: the die expression being read,
  // a closed group, or nothing (after a number, a parenthesis or arithmetic).
  const state: { die: { head: Lexeme; bound: Lexeme[] } | undefined; group: boolean } = {
    die: undefined,
    group: false
  }
  for (const lexeme of lexemes) {
    const at = lexeme.start
    switch (lexeme.role) {
      case 'pool': {
        if (lexeme.sign === '+' || lexeme.sign === '-') {
          items.push({ t: 'op', op: lexeme.sign, at })
        }
        const die = { head: lexeme, bound: [] }
        items.push({ t: 'die', index: dice.length, at })
        dice.push(die)
        state.die = die
        state.group = false
        break
      }
      case 'modifier': {
        const arithmetic = ARITHMETIC_TEXT.exec(lexeme.text)
        if (isArithmetic(lexeme) && arithmetic) {
          items.push({ t: 'op', op: arithmetic[1] as Operator | '**', at })
          items.push({
            t: 'num',
            value: Number(arithmetic[2]),
            at: at + (arithmetic[1]?.length ?? 1)
          })
          state.die = undefined
          state.group = false
        } else if (state.die !== undefined) {
          state.die.bound.push(lexeme)
        } else if (state.group) {
          items.push({ t: 'gmod', lexeme, at })
        } else {
          items.push({ t: 'stray', lexeme, at })
        }
        break
      }
      case 'annotation': {
        // An annotation names the die expression it follows; one written after
        // arithmetic (`2d6+3[fire]`) names the die expression before it.
        const named = state.die ?? dice.at(-1)
        if (named === undefined) items.push({ t: 'stray', lexeme, at })
        else named.bound.push(lexeme)
        break
      }
      case 'operator':
        items.push({ t: 'op', op: lexeme.text as Operator | '**', at })
        state.die = undefined
        state.group = false
        break
      case 'number':
        items.push({ t: 'num', value: Number(lexeme.text), at })
        state.die = undefined
        state.group = false
        break
      case 'open':
      case 'separator':
        items.push({ t: lexeme.text as '(' | '{' | ',', at })
        state.die = undefined
        state.group = false
        break
      case 'close':
        items.push({ t: lexeme.text as ')' | '}', at })
        state.die = undefined
        state.group = lexeme.text === '}'
        break
      default:
        items.push({ t: 'stray', lexeme, at })
    }
  }
  return { items, dice }
}

const KEEP_FORM = /^k(h|l)?(\d*)$/i
const DROP_FORM = /^(l|h)(\d*)$/i
const COUNT_FORM = /^#\{((?:>=|<=|>|<|=)?\d+(?:,(?:>=|<=|>|<|=)?\d+)*)\}$/

function conditionMatcher(list: string): (total: number) => boolean {
  const tests = list.split(',').map(part => {
    const [, op = '=', digits = '0'] = /^(>=|<=|>|<|=)?(\d+)$/.exec(part) ?? []
    const n = Number(digits)
    switch (op) {
      case '>=':
        return (v: number) => v >= n
      case '<=':
        return (v: number) => v <= n
      case '>':
        return (v: number) => v > n
      case '<':
        return (v: number) => v < n
      default:
        return (v: number) => v === n
    }
  })
  return total => tests.some(test => test(total))
}

/** A pool group's modifier from its lexeme (Foundry spellings already resolved), or an error. */
function groupModifier(lexeme: Lexeme, members: number): GroupModifier | ExpressionError {
  const text = lexeme.text
  const keep = KEEP_FORM.exec(text)
  const drop = DROP_FORM.exec(text)
  const count = COUNT_FORM.exec(text)
  if (keep) {
    const n = keep[2] === '' || keep[2] === undefined ? 1 : Number(keep[2])
    if (n < 1 || n > members) {
      return {
        message: `"${text}" keeps ${n} of a group of ${members}`,
        position: lexeme.start
      }
    }
    return { kind: 'keep', which: keep[1]?.toLowerCase() === 'l' ? 'lowest' : 'highest', count: n }
  }
  if (drop) {
    const n = drop[2] === '' || drop[2] === undefined ? 1 : Number(drop[2])
    if (n < 1 || n > members) {
      return {
        message: `"${text}" drops ${n} of a group of ${members}`,
        position: lexeme.start
      }
    }
    return { kind: 'drop', which: drop[1]?.toLowerCase() === 'h' ? 'highest' : 'lowest', count: n }
  }
  if (count?.[1] !== undefined) return { kind: 'count', matches: conditionMatcher(count[1]) }
  return {
    message: `A pool group takes only Keep, Drop and Count, not "${text}"`,
    position: lexeme.start
  }
}

class Failure {
  constructor(readonly error: ExpressionError) {}
}

/** Recursive descent over the items; throws a Failure, which `buildExpression` catches. */
function parser(items: readonly Item[], end: number) {
  const cursor = { i: 0 }
  const peek = (): Item | undefined => items[cursor.i]
  const next = (): Item | undefined => items[cursor.i++]
  const fail = (message: string, position: number): never => {
    throw new Failure({ message, position })
  }
  const describe = (item: Item | undefined): string => {
    if (item === undefined) return 'the end'
    if (item.t === 'stray' || item.t === 'gmod') return `"${item.lexeme.text}"`
    if (item.t === 'op') return `"${item.op}"`
    if (item.t === 'num') return `"${item.value}"`
    if (item.t === 'die') return 'a die'
    return `"${item.t}"`
  }

  const primary = (): ExprNode => {
    const item = next()
    if (item === undefined) return fail('Expected a die, a number or "(" at the end', end)
    switch (item.t) {
      case 'die':
        return { type: 'die', index: item.index }
      case 'num':
        return { type: 'number', value: item.value }
      case '(': {
        if (peek()?.t === ')') return fail('Parentheses hold an expression', item.at)
        const operand = expression()
        const close = next()
        if (close?.t !== ')') {
          return fail('A "(" has no ")" to close it', close?.at ?? item.at)
        }
        return { type: 'paren', operand }
      }
      case '{': {
        const members = [expression()]
        while (peek()?.t === ',') {
          next()
          members.push(expression())
        }
        const close = next()
        if (close?.t !== '}') return fail('A "{" has no "}" to close it', close?.at ?? item.at)
        const modifiers: GroupModifier[] = []
        while (peek()?.t === 'gmod') {
          const lexeme = (next() as Extract<Item, { t: 'gmod' }>).lexeme
          const modifier = groupModifier(lexeme, members.length)
          if ('message' in modifier) return fail(modifier.message, modifier.position)
          if (modifiers.some(m => m.kind === 'count')) {
            return fail(`"${lexeme.text}" comes after a count, which ends the group`, lexeme.start)
          }
          modifiers.push(modifier)
        }
        return { type: 'group', members, modifiers }
      }
      default:
        return fail(`Expected a die, a number or "(" before ${describe(item)}`, item.at)
    }
  }

  const unary = (): ExprNode => {
    const item = peek()
    if (item?.t === 'op' && (item.op === '-' || item.op === '+')) {
      next()
      const operand = unary()
      return item.op === '-' ? { type: 'negate', operand } : operand
    }
    return primary()
  }

  const multiplicative = (operator: Item | undefined): operator is Extract<Item, { t: 'op' }> =>
    operator?.t === 'op' && (operator.op === '*' || operator.op === '//' || operator.op === '%')

  const term = (): ExprNode => {
    const state = { left: unary() }
    while (multiplicative(peek())) {
      const operator = next() as Extract<Item, { t: 'op' }>
      state.left = {
        type: 'binary',
        op: operator.op as Operator,
        left: state.left,
        right: unary()
      }
    }
    return state.left
  }

  function expression(): ExprNode {
    const state = { left: term() }
    for (;;) {
      const operator = peek()
      if (operator?.t !== 'op') break
      if (operator.op === '**') {
        next()
        const factor = next()
        if (factor?.t !== 'num') return fail('"**" takes a number', operator.at)
        state.left = { type: 'scale', operand: state.left, factor: factor.value }
        // Multiplying on after `**N` still takes in everything before it.
        while (multiplicative(peek())) {
          const op = next() as Extract<Item, { t: 'op' }>
          state.left = { type: 'binary', op: op.op as Operator, left: state.left, right: unary() }
        }
      } else if (operator.op === '+' || operator.op === '-') {
        next()
        state.left = {
          type: 'binary',
          op: operator.op,
          left: state.left,
          right: term()
        }
      } else break
    }
    return state.left
  }

  return {
    parse: (): ExprNode => {
      const tree = expression()
      const rest = peek()
      if (rest !== undefined) {
        if (rest.t === 'stray' || rest.t === 'gmod') {
          const after = items[cursor.i - 1]
          const where =
            after?.t === ')' ? 'a parenthesis' : after?.t === 'num' ? 'a number' : 'arithmetic'
          return fail(`"${rest.lexeme.text}" cannot follow ${where}`, rest.at)
        }
        return fail(`Unexpected ${describe(rest)}`, rest.at)
      }
      return tree
    }
  }
}

function hasDie(node: ExprNode): boolean {
  switch (node.type) {
    case 'die':
      return true
    case 'number':
      return false
    case 'negate':
    case 'paren':
    case 'scale':
      return hasDie(node.operand)
    case 'binary':
      return hasDie(node.left) || hasDie(node.right)
    case 'group':
      return node.members.some(hasDie)
  }
}

/** Every divisor written as a number is positive: `//0` and `%0` are errors. */
function zeroDivisor(node: ExprNode): boolean {
  switch (node.type) {
    case 'binary':
      return (
        ((node.op === '//' || node.op === '%') &&
          node.right.type === 'number' &&
          node.right.value === 0) ||
        zeroDivisor(node.left) ||
        zeroDivisor(node.right)
      )
    case 'negate':
    case 'paren':
    case 'scale':
      return zeroDivisor(node.operand)
    case 'group':
      return node.members.some(zeroDivisor)
    default:
      return false
  }
}

/** Read the arithmetic of a notation's lexemes into a tree over its die expressions. */
export function buildExpression(
  lexemes: readonly Lexeme[],
  end: number
): { readonly tree: ExprNode; readonly dice: readonly DieUnit[] } | ExpressionError {
  const { items, dice } = itemize(lexemes)
  try {
    const tree = parser(items, end).parse()
    if (!hasDie(tree)) return { message: 'A notation needs at least one die', position: 0 }
    if (zeroDivisor(tree)) {
      const at = lexemes.find(t => /^(?:\/\/|%)0+$/.test(t.text))?.start ?? 0
      return { message: 'A divisor must be a positive integer', position: at }
    }
    return { tree, dice }
  } catch (error) {
    if (error instanceof Failure) return error.error
    throw error
  }
}

// ---------------------------------------------------------------------------
// Folding a sum of die expressions back into die expressions (see the top).

type ChainOp = '*' | '//' | '%'

interface Term {
  readonly sign: 1 | -1
  readonly factors: readonly { readonly op: ChainOp | undefined; readonly node: ExprNode }[]
}

function terms(node: ExprNode, sign: 1 | -1, out: Term[]): boolean {
  if (node.type === 'binary' && (node.op === '+' || node.op === '-')) {
    return (
      terms(node.left, sign, out) &&
      terms(node.right, node.op === '-' ? (-sign as 1 | -1) : sign, out)
    )
  }
  const factors: { op: ChainOp | undefined; node: ExprNode }[] = []
  const chain = (n: ExprNode): boolean => {
    if (n.type === 'binary' && (n.op === '*' || n.op === '//' || n.op === '%')) {
      if (!chain(n.left)) return false
      factors.push({ op: n.op, node: n.right })
      return true
    }
    factors.push({ op: undefined, node: n })
    return true
  }
  // A leading sign negates the term it is written on (`-1d6+2`).
  const unwrapped = node.type === 'negate' ? node.operand : node
  const termSign = node.type === 'negate' ? (-sign as 1 | -1) : sign
  if (!chain(unwrapped)) return false
  // A sign on the first factor negates the whole product (`-1d6*2`).
  const lead = factors[0]
  if (lead?.node.type === 'negate') {
    factors[0] = { op: undefined, node: lead.node.operand }
    out.push({ sign: -termSign as 1 | -1, factors })
    return true
  }
  out.push({ sign: termSign, factors })
  return true
}

const truncDiv = (a: number, b: number): number => Math.trunc(a / b)

/** The value of a chain of numbers, or undefined when a factor is not a number. */
function constantValue(term: Term): number | undefined {
  const values = term.factors.map(f => (f.node.type === 'number' ? f.node.value : undefined))
  if (values.some(v => v === undefined)) return undefined
  return term.factors.reduce<number>((acc, f, i) => {
    const v = values[i] ?? 0
    if (f.op === undefined) return v
    return f.op === '*' ? acc * v : f.op === '//' ? truncDiv(acc, v) : acc % v
  }, 0)
}

/** A die expression with the arithmetic it carries, once folded. */
export interface FoldedDie {
  readonly index: number
  readonly sign: '+' | '-' | ''
  /** Arithmetic modifier text in the order it runs: `*2`, `//3`, `%4`, `+5`, `**2`. */
  readonly arithmetic: readonly string[]
}

/**
 * Fold a notation that is a sum of die expressions, each times or divided by
 * numbers, and numbers, into its die expressions (see the top of this module).
 * Undefined when the notation needs its tree.
 */
export function simplify(tree: ExprNode, diceCount: number): readonly FoldedDie[] | undefined {
  const root = tree.type === 'scale' ? tree.operand : tree
  const scale = tree.type === 'scale' ? tree.factor : undefined
  const list: Term[] = []
  if (!terms(root, 1, list)) return undefined
  const folded: { index: number; sign: 1 | -1; ops: string[]; plus: number }[] = []
  const pending = { constant: 0 }
  for (const term of list) {
    const constant = constantValue(term)
    if (constant !== undefined) {
      // A number joins the nearest added die expression before it, or the first
      // one after it, so the record of a subtracted pool keeps plain notation.
      const last = folded.findLast(f => f.sign === 1)
      if (last === undefined) pending.constant += term.sign * constant
      else last.plus += term.sign * constant
      continue
    }
    const dieAt = term.factors.findIndex(f => f.node.type === 'die')
    const dieNode = term.factors[dieAt]?.node
    if (dieNode?.type !== 'die') return undefined
    const before = term.factors.slice(0, dieAt)
    const after = term.factors.slice(dieAt + 1)
    // Numbers before the die commute with it only when they multiply.
    if (before.some(f => f.node.type !== 'number')) return undefined
    if (term.factors[dieAt]?.op !== undefined && term.factors[dieAt]?.op !== '*') return undefined
    if (before.slice(1).some(f => f.op !== '*')) return undefined
    if (after.some(f => f.node.type !== 'number')) return undefined
    const lead = before.reduce((acc, f) => acc * (f.node.type === 'number' ? f.node.value : 1), 1)
    const ops: { op: ChainOp; value: number }[] =
      before.length > 0 ? [{ op: '*', value: lead }] : []
    for (const f of after) {
      const value = f.node.type === 'number' ? f.node.value : 0
      const prev = ops.at(-1)
      const op = f.op ?? '*'
      // Repeats of `*` and of `//` compose into one: (a // b) // c is a // (b * c).
      if (prev !== undefined && prev.op === op && op !== '%') prev.value *= value
      else ops.push({ op, value })
    }
    if (new Set(ops.map(o => o.op)).size !== ops.length) return undefined
    folded.push({
      index: dieNode.index,
      sign: term.sign,
      ops: ops.map(o => `${o.op}${o.value}`),
      plus: 0
    })
  }
  if (folded.length === 0 || folded.length !== diceCount) return undefined
  if (pending.constant !== 0) {
    // With every die subtracted (`-1d4+2`, `2-1d6`) the numbers have no die to
    // join: inside a subtracted pool they would show with the opposite sign in
    // its record and steps. Such a notation keeps its tree, like `(1d8+4)*2`.
    const added = folded.find(f => f.sign === 1)
    if (added === undefined) return undefined
    added.plus += pending.constant
  }
  if (scale !== undefined && folded.length !== 1) return undefined
  // The order the die expressions were written in.
  const ordered = folded.every((f, i) => f.index === i)
  if (!ordered) return undefined
  return folded.map((f, i) => ({
    index: f.index,
    sign: f.sign === -1 ? '-' : i === 0 ? '' : '+',
    arithmetic: [
      ...f.ops,
      ...(f.plus === 0 ? [] : [f.plus > 0 ? `+${f.plus}` : `-${-f.plus}`]),
      ...(scale !== undefined ? [`**${scale}`] : [])
    ]
  }))
}

// ---------------------------------------------------------------------------

/** Total of a pool group's members after its modifiers (RDN 8.10). */
function groupTotal(values: readonly number[], modifiers: readonly GroupModifier[]): number {
  const kept = modifiers.reduce<number[]>(
    (current, modifier) => {
      if (modifier.kind === 'count') return current
      // Drop the lowest or highest; of tied members, the one written first goes.
      const remove =
        modifier.kind === 'keep' ? Math.max(current.length - modifier.count, 0) : modifier.count
      const which =
        modifier.kind === 'keep'
          ? modifier.which === 'highest'
            ? 'lowest'
            : 'highest'
          : modifier.which
      const order = current
        .map((value, i) => ({ value, i }))
        .sort((a, b) => (which === 'lowest' ? a.value - b.value : b.value - a.value) || a.i - b.i)
      const gone = new Set(order.slice(0, remove).map(o => o.i))
      return current.filter((_, i) => !gone.has(i))
    },
    [...values]
  )
  const count = modifiers.find(m => m.kind === 'count')
  return count?.kind === 'count'
    ? kept.filter(v => count.matches(v)).length
    : kept.reduce((a, b) => a + b, 0)
}

/** The total of an expression from its die expressions' totals, in written order. */
export function evaluateExpression(
  node: ExprNode,
  dieTotals: readonly number[],
  divideByZero: () => never
): number {
  const ev = (n: ExprNode): number => evaluateExpression(n, dieTotals, divideByZero)
  switch (node.type) {
    case 'number':
      return node.value
    case 'die':
      return dieTotals[node.index] ?? 0
    case 'negate':
      return -ev(node.operand)
    case 'paren':
      return ev(node.operand)
    case 'scale':
      return ev(node.operand) * node.factor
    case 'group':
      return groupTotal(node.members.map(ev), node.modifiers)
    case 'binary': {
      const left = ev(node.left)
      const right = ev(node.right)
      switch (node.op) {
        case '+':
          return left + right
        case '-':
          return left - right
        case '*':
          return left * right
        case '//':
          if (right === 0) return divideByZero()
          return truncDiv(left, right)
        case '%':
          if (right === 0) return divideByZero()
          return left % right
      }
    }
  }
}

/**
 * Each die expression's sign in the tree: `-` where the expression subtracts its
 * total (`2d8-(1d4)`, `-(1d6)*2`), `+` where it adds it, and undefined where no
 * sign holds (in a pool group, beside another die in a product, or under `//`
 * or `%`). Read by the records, so `diceMaximum` and the notation see it.
 */
export function dieSigns(tree: ExprNode): ReadonlyMap<number, '+' | '-' | undefined> {
  const signs = new Map<number, '+' | '-' | undefined>()
  const walk = (node: ExprNode, sign: 1 | -1 | undefined): void => {
    switch (node.type) {
      case 'die':
        signs.set(node.index, sign === undefined ? undefined : sign === 1 ? '+' : '-')
        return
      case 'number':
        return
      case 'negate':
        walk(node.operand, sign === undefined ? undefined : (-sign as 1 | -1))
        return
      case 'paren':
        walk(node.operand, sign)
        return
      case 'scale':
        walk(node.operand, node.factor === 0 ? undefined : sign)
        return
      case 'group':
        for (const member of node.members) walk(member, undefined)
        return
      case 'binary': {
        if (node.op === '+' || node.op === '-') {
          walk(node.left, sign)
          walk(
            node.right,
            sign === undefined ? undefined : node.op === '-' ? (-sign as 1 | -1) : sign
          )
          return
        }
        if (node.op === '*') {
          const factor = (n: ExprNode): number | undefined =>
            n.type === 'number' ? n.value : n.type === 'paren' ? factor(n.operand) : undefined
          const right = factor(node.right)
          const left = factor(node.left)
          walk(node.left, right !== undefined && right > 0 ? sign : undefined)
          walk(node.right, left !== undefined && left > 0 ? sign : undefined)
          return
        }
        walk(node.left, undefined)
        walk(node.right, undefined)
      }
    }
  }
  walk(tree, 1)
  return signs
}
