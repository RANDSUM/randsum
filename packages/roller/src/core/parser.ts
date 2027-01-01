// The RDN parser: lexemes to one expression tree (Appendix F, Section 8.7), with
// every alternative spelling rewritten to its RDN modifier (Section 8.9) and every
// rule the spec sets on notation checked once, in check.ts.
import type {
  BinaryOperator,
  Comparator,
  Condition,
  DiceNode,
  DieCore,
  Expression,
  FunctionName,
  GroupNode,
  Modifier,
  ModifierKind,
  Notation,
  Span
} from './ast'
import { checkDiceNode, checkGroupNode, checkNotation, isTotalPhase, mergeFlags } from './check'
import { lex, type Lexeme } from './lexer'
import { LIMITS, reject } from './reject'

const OPERATORS = new Set(['add-op', 'mul-op', 'div-op'])

export function parse(notation: string): Notation {
  const lexemes = lex(notation)
  checkWhitespace(notation, lexemes)
  const parser = new Parser(notation, lexemes)
  const expression = annotate(parser.expression(), parser.lateAnnotations)
  const repeat = parser.repeats()
  parser.end()
  const parsed: Notation = { source: notation, expression, repeat }
  checkNotation(parsed)
  return parsed
}

/** Attaches each annotation written after a number to the die expression it names (Section 6.8.2). */
function annotate(e: Expression, late: ReadonlyMap<DiceNode, string>): Expression {
  if (late.size === 0) return e
  switch (e.type) {
    case 'dice': {
      const annotation = late.get(e)
      return annotation === undefined ? e : { ...e, annotation }
    }
    case 'unary':
      return { ...e, operand: annotate(e.operand, late) }
    case 'function':
      return { ...e, argument: annotate(e.argument, late) }
    case 'binary':
      return { ...e, left: annotate(e.left, late), right: annotate(e.right, late) }
    case 'paren':
      return { ...e, inner: annotate(e.inner, late) }
    case 'group':
      return { ...e, members: e.members.map(m => annotate(m, late)) }
    default:
      return e
  }
}

/**
 * Whitespace may fall around an operator, after `(` or `{`, before `)` or `}`,
 * and around a pool group's comma, and nowhere else between lexemes (Section 8.2).
 */
function checkWhitespace(notation: string, lexemes: readonly Lexeme[]): void {
  lexemes.forEach((lexeme, i) => {
    const previous = lexemes[i - 1]
    // `cs>=7*2` and `4d6>=4*2` read as a weight outside Count's braces, which no
    // spelling takes (Section 8.8.1). After any other spelling (`4d6r<2*2`) `*` multiplies.
    if (
      lexeme.literal === '*' &&
      !lexeme.spaced &&
      previous?.kind === 'alternative' &&
      previous.feature === 'Count' &&
      /^(?:>=|<=|>|<|=)?[0-9]+$/.test(previous.operand)
    ) {
      reject(
        notation,
        `A weight is written only inside Count's braces, as #{${/^[<>=]/.test(previous.operand) ? previous.operand : previous.text}*W}: "${previous.text}*" is not one (Section 8.8.1)`,
        lexeme
      )
    }
    if (!lexeme.spaced) return
    const ok =
      OPERATORS.has(lexeme.rule) ||
      [')', '}', ','].includes(lexeme.literal) ||
      (previous !== undefined &&
        (OPERATORS.has(previous.rule) ||
          previous.kind === 'function' ||
          ['(', '{', ','].includes(previous.literal)))
    if (!ok) {
      reject(
        notation,
        `Whitespace may not come before "${lexeme.text}": only around operators, inside parentheses and braces, and around a pool group's commas (Section 8.2)`,
        lexeme
      )
    }
  })
}

class Parser {
  private at = 0
  /** The last die expression read, which a number's annotation names (Section 6.8.2). */
  private lastDice: { node: DiceNode; annotated: boolean } | undefined
  private readonly faces = { listed: 0 }
  /** Whether `/` divides here: within the argument of floor, ceil or round (Section 5.4). */
  private division = false
  /** Annotations written after a number, by the die expression they name. */
  readonly lateAnnotations: Map<DiceNode, string> = new Map()

  constructor(
    private readonly notation: string,
    private readonly lexemes: readonly Lexeme[]
  ) {}

  private peek(): Lexeme | undefined {
    return this.lexemes[this.at]
  }

  private next(): Lexeme {
    const lexeme = this.lexemes[this.at]
    if (lexeme === undefined) {
      return reject(this.notation, 'The notation ends where more is expected (Section 9.5)', {
        start: this.notation.length,
        end: this.notation.length
      })
    }
    this.at += 1
    return lexeme
  }

  private fail(lexeme: Lexeme | undefined, reason: string): never {
    return reject(
      this.notation,
      reason,
      lexeme ?? { start: this.notation.length, end: this.notation.length }
    )
  }

  /** `expression = sum` (Appendix F). */
  expression(): Expression {
    return this.sum()
  }

  /** Reads `read` with `/` allowed or not, as the function or group it is inside sets. */
  private within<T>(division: boolean, read: () => T): T {
    const outer = this.division
    this.division = division
    const result = read()
    this.division = outer
    return result
  }

  /** `sum = [sign] term *( add-op term )`: a sign only opens an expression (Section 8.7). */
  private sum(): Expression {
    const sign = this.peek()?.rule === 'add-op' ? this.next() : undefined
    const node = { value: this.term(sign) }
    while (this.peek()?.rule === 'add-op') {
      node.value = this.binary(node.value, this.next(), this.term())
    }
    return node.value
  }

  private term(sign?: Lexeme): Expression {
    const first = this.factor()
    const node = {
      value:
        sign === undefined
          ? first
          : ({
              type: 'unary',
              op: sign.literal === '-' ? '-' : '+',
              operand: first,
              span: { start: sign.start, end: first.span.end }
            } satisfies Expression)
    }
    for (;;) {
      const op = this.peek()
      if (op?.rule === 'div-op' && !this.division) {
        this.fail(
          op,
          '"/" divides only within the argument of floor, ceil or round; "//" is integer division (Section 5.4)'
        )
      }
      if (op?.rule !== 'mul-op' && op?.rule !== 'div-op') return node.value
      node.value = this.binary(node.value, this.next(), this.factor())
    }
  }

  private binary(left: Expression, op: Lexeme, right: Expression): Expression {
    const symbol = op.literal as BinaryOperator
    if (
      (symbol === '/' || symbol === '//' || symbol === '%') &&
      right.type === 'number' &&
      right.value === 0
    ) {
      this.fail(op, `A divisor of ${symbol} written as 0 is an error (Sections 5.3, 5.4)`)
    }
    return {
      type: 'binary',
      op: symbol,
      left,
      right,
      span: { start: left.span.start, end: right.span.end }
    }
  }

  private factor(): Expression {
    const lexeme = this.next()
    if (lexeme.kind === 'die') return this.dice(lexeme)
    if (lexeme.kind === 'number') return this.number(lexeme)
    if (lexeme.literal === '(') {
      const inner = this.expression()
      const close = this.next()
      if (close.literal !== ')') this.fail(close, 'An unclosed parenthesis (Section 8.7)')
      return { type: 'paren', inner, span: { start: lexeme.start, end: close.end } }
    }
    if (lexeme.kind === 'function') return this.functionCall(lexeme)
    if (lexeme.literal === '{') return this.within(false, () => this.group(lexeme))
    return this.fail(
      lexeme,
      lexeme.kind === 'operator'
        ? `Two operators may not be adjacent: "${lexeme.text}" (Section 8.7)`
        : `Expected a die, a number, "(" or "{" where "${lexeme.text}" is (Section 8.7)`
    )
  }

  /** `floor(x)`, `ceil(x)`, `round(x)`, `abs(x)`: `/` divides within all but abs (Section 5.4). */
  private functionCall(lexeme: Lexeme): Expression {
    const name = lexeme.literal.toLowerCase() as FunctionName
    const argument = this.within(name !== 'abs', () => this.expression())
    const close = this.next()
    if (close.literal !== ')') this.fail(close, `An unclosed ${name}( (Section 5.4)`)
    return { type: 'function', name, argument, span: { start: lexeme.start, end: close.end } }
  }

  private number(lexeme: Lexeme): Expression {
    const value = integer(this.notation, lexeme.operand, lexeme)
    const annotation = this.peek()?.kind === 'annotation' ? this.next() : undefined
    if (annotation !== undefined) {
      // An annotation after a number names the die expression before it (Section 6.8.2).
      const last = this.lastDice
      if (last === undefined) {
        this.fail(
          annotation,
          'An annotation names a die expression, and none comes before it (Section 6.8.2)'
        )
      }
      if (last.annotated)
        this.fail(annotation, 'A die expression takes at most one annotation (Section 6.8.2)')
      last.annotated = true
      this.lateAnnotations.set(last.node, annotation.operand.slice(0, -1))
    }
    return { type: 'number', value, span: { start: lexeme.start, end: (annotation ?? lexeme).end } }
  }

  private group(open: Lexeme): GroupNode {
    const members: Expression[] = [this.expression()]
    for (;;) {
      const lexeme = this.next()
      if (lexeme.literal === ',') members.push(this.expression())
      else if (lexeme.literal === '}') {
        const modifiers = this.suffixes().map(t => groupModifier(this.notation, t))
        const end = modifiers.at(-1)?.span.end ?? lexeme.end
        const node: GroupNode = {
          type: 'group',
          members,
          modifiers,
          span: { start: open.start, end }
        }
        checkGroupNode(this.notation, node)
        return node
      } else this.fail(lexeme, 'A pool group is closed by "}" (Section 8.10)')
    }
  }

  /** The modifier and annotation lexemes after a die core or a pool group. */
  private suffixes(): Lexeme[] {
    const out: Lexeme[] = []
    for (;;) {
      const lexeme = this.peek()
      if (
        lexeme === undefined ||
        !['modifier', 'alternative', 'directive', 'annotation'].includes(lexeme.kind) ||
        lexeme.rule === 'repeat'
      ) {
        return out
      }
      out.push(this.next())
    }
  }

  private dice(lexeme: Lexeme): DiceNode {
    const core = dieCore(this.notation, lexeme, this.faces)
    const suffixes = this.suffixes()
    const annotations = suffixes.filter(t => t.kind === 'annotation')
    if (annotations.length > 1) {
      this.fail(annotations[1], 'A die expression takes at most one annotation (Section 6.8.2)')
    }
    const modifierLexemes = suffixes.filter(t => t.kind !== 'annotation')
    // An `x` and digits followed only by an annotation (and repeats) is a misplaced
    // repeat (Sections 6.8.3, 8.8).
    const lastModifier = modifierLexemes.at(-1)
    const annotation = annotations[0]
    if (
      lastModifier?.rule === 'alt-x' &&
      /^[0-9]+$/.test(lastModifier.operand) &&
      annotation !== undefined &&
      annotation.start > lastModifier.start &&
      this.lexemes.slice(this.at).every(t => t.rule === 'repeat')
    ) {
      this.fail(lastModifier, 'A repeat must come last, after the annotation (Section 8.8)')
    }
    // An `x` and digits alone at the end is a repeat, whose N is a positive
    // integer: `4d6x02` is no explosion on 2 (Sections 6.8.3, 8.8, P9).
    if (
      lastModifier?.rule === 'alt-x' &&
      /^[0-9]+$/.test(lastModifier.operand) &&
      annotation === undefined &&
      this.lexemes.slice(this.at).every(t => t.rule === 'repeat')
    ) {
      this.fail(
        lastModifier,
        `"${lastModifier.text}" is a repeat, and its count is a positive integer (Section 6.8.3)`
      )
    }
    const written = diceModifiers(this.notation, core, modifierLexemes)
    checkDiceNode(this.notation, core, written)
    const modifiers = mergeFlags(written)
    const end = suffixes.at(-1)?.end ?? lexeme.end
    const node: DiceNode = {
      type: 'dice',
      core,
      modifiers,
      ...(annotation === undefined ? {} : { annotation: annotation.operand.slice(0, -1) }),
      span: { start: lexeme.start, end }
    }
    this.lastDice = { node, annotated: annotation !== undefined }
    return node
  }

  repeats(): number {
    const state = { count: 1 }
    while (this.peek()?.rule === 'repeat') {
      const lexeme = this.next()
      state.count *= integer(this.notation, lexeme.operand, lexeme)
    }
    return state.count
  }

  end(): void {
    const lexeme = this.peek()
    if (lexeme !== undefined) {
      this.fail(
        lexeme,
        lexeme.literal === ')'
          ? 'An unbalanced ")" (Section 8.7)'
          : `Unexpected "${lexeme.text}" (Section 8.3)`
      )
    }
  }
}

/** A non-negative integer operand, which must be exact (Section 9.4). */
export function integer(notation: string, text: string, span: Span): number {
  const value = Number(text)
  if (!Number.isSafeInteger(value)) {
    reject(notation, `${text} is larger than an exact integer can hold (Section 9.4)`, span)
  }
  return value
}

const FATE: readonly number[] = [-1, 0, 1]
const FUDGE_2: readonly number[] = [-2, -1, 0, 1, 2]

/** Faces listed so far, so that a short notation cannot list millions (Section 13.1). */
interface FaceBudget {
  listed: number
}

export function dieCore(
  notation: string,
  lexeme: Lexeme,
  faces: FaceBudget = { listed: 0 }
): DieCore {
  const quantity = lexeme.quantity ?? 1
  const operand = lexeme.operand
  switch (lexeme.rule) {
    case 'standard-die':
      return { type: 'numbered', quantity, sides: integer(notation, operand, lexeme), draw: false }
    case 'percentile-die':
      return { type: 'numbered', quantity, sides: 100, draw: false, percentile: true }
    case 'draw-die':
      return { type: 'numbered', quantity, sides: integer(notation, operand, lexeme), draw: true }
    case 'fate-die':
      return { type: 'faces', quantity, faces: operand === '.2' ? FUDGE_2 : FATE, alias: 'fate' }
    case 'zero-bias-die': {
      const sides = integer(notation, operand, lexeme)
      if (sides > LIMITS.sides) reject(notation, `A die has at most ${LIMITS.sides} sides`, lexeme)
      faces.listed += sides
      if (faces.listed > LIMITS.sides) {
        reject(
          notation,
          `The notation's dice list more than ${LIMITS.sides} faces in all (Section 9.4)`,
          lexeme
        )
      }
      return {
        type: 'faces',
        quantity,
        faces: Array.from({ length: sides }, (_, i) => i),
        alias: 'zero-bias'
      }
    }
    case 'coin-die':
      return { type: 'faces', quantity, faces: [0, 1], alias: 'coin' }
    default: {
      // Custom Faces: `{a, b}`, each face trimmed of U+0020 only (Sections 4.2, 8.2).
      const labels = operand
        .slice(1, -1)
        .split(',')
        .map(face => face.replace(/^ +| +$/g, ''))
      const numeric = labels.every(face => /^-?[0-9]+$/.test(face))
      return {
        type: 'faces',
        quantity,
        faces: numeric ? labels.map(face => integer(notation, face, lexeme)) : labels
      }
    }
  }
}

const CONDITION = /^(>=|<=|>|<|=)?([0-9]+)(?:\*([0-9]+))?$/

/**
 * A condition list: `{>=7,<3}` or a bare `>=7`. A bare number takes `bare`. A
 * weight, `*W`, lexes only in Count's braces (Section 8.8.1).
 */
function conditions(notation: string, text: string, span: Span, bare: Comparator): Condition[] {
  const inner = text.startsWith('{') ? text.slice(1, -1) : text
  return inner.split(',').map(part => {
    const match = CONDITION.exec(part)
    if (match === null) return reject(notation, `"${part}" is not a condition (Section 5.1)`, span)
    const op = (match[1] ?? bare) as Comparator
    const value = integer(notation, match[2] ?? '', span)
    const weight = match[3]
    return weight === undefined
      ? { op, value }
      : { op, value, weight: integer(notation, weight, span) }
  })
}

/** The modifier a pool group lexeme is, of those a group takes (Section 8.10). */
function groupModifier(notation: string, lexeme: Lexeme): Modifier {
  const base = { span: { start: lexeme.start, end: lexeme.end }, text: lexeme.text }
  const count = /^[0-9]+$/.test(lexeme.operand) ? integer(notation, lexeme.operand, lexeme) : 1
  switch (lexeme.rule) {
    case 'mod-keep':
      return { type: 'keep', end: 'highest', count, ...base }
    case 'mod-keep-lowest':
      return { type: 'keep', end: 'lowest', count, ...base }
    case 'mod-drop-lowest':
      return { type: 'drop', end: 'lowest', count, ...base }
    case 'mod-drop-highest':
      return { type: 'drop', end: 'highest', count, ...base }
    case 'alt-drop':
      return {
        type: 'drop',
        end: ['dh', 'ph'].includes(lexeme.literal.toLowerCase()) ? 'highest' : 'lowest',
        count,
        ...base
      }
    case 'mod-count':
      return {
        type: 'count',
        conditions: conditions(notation, lexeme.operand, lexeme, '='),
        ...base
      }
    case 'alt-target':
      return {
        type: 'count',
        conditions: [
          { op: lexeme.literal as Comparator, value: integer(notation, lexeme.operand, lexeme) }
        ],
        ...base
      }
    case 'alt-count':
      if ((lexeme.literal === 'cs' || lexeme.literal === 'cf') && lexeme.operand !== '') {
        return {
          type: 'count',
          conditions: conditions(notation, lexeme.operand, lexeme, '='),
          ...base
        }
      }
      return reject(
        notation,
        "A pool group's count needs a target, such as cs>=10 (Section 8.10)",
        lexeme
      )
    default:
      return reject(
        notation,
        `A pool group takes only Keep, Drop and Count, not "${lexeme.text}" (Section 8.10)`,
        lexeme
      )
  }
}

/** Whether a die's faces run 1 to S, so a target can be taken from it (Section 8.9). */
function numbered(core: DieCore): core is Extract<DieCore, { type: 'numbered' }> {
  return core.type === 'numbered'
}

/** Features whose condition a bare comparison straight after them could be (Section 8.9). */
const EXPLOSIONS: ReadonlySet<string> = new Set([
  'Explode',
  'Explode Once',
  'Explode Limit',
  'Compound',
  'Penetrate',
  'Inflation',
  'Reduction'
])

/**
 * The die expression's modifiers in RDN form, in written order. Alternative
 * spellings are rewritten (Section 8.9): `min` with `max` is one Cap and `cs` with
 * `df` one Count.
 */
function diceModifiers(notation: string, core: DieCore, lexemes: readonly Lexeme[]): Modifier[] {
  const hasCs = lexemes.some(t => t.rule === 'alt-count' && t.literal === 'cs')
  const out: Modifier[] = []
  lexemes.forEach((lexeme, i) => {
    const before = lexemes[i - 1]
    if (
      lexeme.rule === 'alt-target' &&
      before !== undefined &&
      EXPLOSIONS.has(before.feature) &&
      !before.text.endsWith('}')
    ) {
      reject(
        notation,
        `"${before.text}${lexeme.text}" could be an explosion's condition or a Count: put the condition in braces, or write #{${lexeme.text}} for a Count (Section 8.9)`,
        lexeme
      )
    }
    const modifier = diceModifier(notation, core, lexeme, hasCs)
    const merged = mergeSpelling(out, modifier, lexeme)
    if (!merged) out.push(modifier)
  })
  return out.map(m =>
    m.type === 'count' && /^(cs|df)/i.test(m.text) && /df|cs/i.test(m.text.slice(2))
      ? botch(notation, core, m)
      : m
  )
}

/**
 * `cs` with `df` is Count Successes with a botch threshold, `S{N,B}`: `cs` must
 * name an at-or-above threshold and `df` an at-or-below one (Section 8.9).
 */
function botch(notation: string, core: DieCore, m: Modifier): Modifier {
  if (m.type !== 'count') return m
  const highest = numbered(core) ? core.sides : undefined
  const csFirst = /^cs/i.test(m.text)
  const [first, second] = m.conditions
  const success = csFirst ? first : second
  const failure = csFirst ? second : first
  const upper =
    success !== undefined &&
    (success.op === '>=' || success.op === '>' || (success.op === '=' && success.value === highest))
  const lower =
    failure !== undefined &&
    (failure.op === '<=' || failure.op === '<' || (failure.op === '=' && failure.value === 1))
  if (!upper || !lower || m.conditions.length !== 2) {
    reject(
      notation,
      `"${m.text}": a df beside a cs must name an at-or-below threshold, and the cs an at-or-above one (Section 8.9)`,
      m.span
    )
  }
  return {
    ...m,
    conditions: [
      success.op === '=' ? { op: '>=', value: success.value } : success,
      failure.op === '=' ? { op: '<=', value: failure.value } : failure
    ]
  }
}

/** Folds `min` into `max` (one Cap) and `df` into `cs` (one Count). */
function mergeSpelling(out: Modifier[], modifier: Modifier, lexeme: Lexeme): boolean {
  const pairs: Readonly<Record<string, string>> = {
    min: 'ma',
    max: 'mi',
    mi: 'ma',
    ma: 'mi',
    cs: 'df',
    df: 'cs'
  }
  const partner = pairs[lexeme.literal.toLowerCase()]
  if (partner === undefined || lexeme.kind !== 'alternative') return false
  const index = out.findIndex(
    m => m.text.toLowerCase().startsWith(partner) && m.type === modifier.type
  )
  const found = out[index]
  if (found === undefined || !('conditions' in found) || !('conditions' in modifier)) return false
  // Only a pair with nothing of its own phase between is one modifier; otherwise
  // the repeat rules see two (Section 6.9).
  const phase = isTotalPhase(modifier)
  if (out.slice(index + 1).some(m => m.type !== 'sort' && isTotalPhase(m) === phase)) return false
  const conditionsOf = (m: Modifier): readonly Condition[] =>
    'conditions' in m && m.conditions !== undefined ? m.conditions : []
  out[index] = {
    ...found,
    conditions: [...conditionsOf(found), ...conditionsOf(modifier)],
    text: `${found.text}${modifier.text}`,
    span: { start: found.span.start, end: modifier.span.end }
  } as Modifier
  return true
}

export function diceModifier(
  notation: string,
  core: DieCore,
  lexeme: Lexeme,
  hasCs: boolean
): Modifier {
  const base = { span: { start: lexeme.start, end: lexeme.end }, text: lexeme.text }
  const flagged = (kind: ModifierKind, flag: string): Modifier =>
    lexeme.operand === '' ? { ...kind, ...base, flag } : { ...kind, ...base }
  const make = (kind: ModifierKind): Modifier => ({ ...kind, ...base })
  const list = (bare: Comparator): Condition[] => conditions(notation, lexeme.operand, lexeme, bare)
  const maybeList = (bare: Comparator): { conditions?: Condition[] } =>
    lexeme.operand === '' ? {} : { conditions: list(bare) }
  const count = (fallback: number): number =>
    lexeme.operand === '' ? fallback : integer(notation, lexeme.operand, lexeme)
  // A spelling with no condition takes its target from the die (Section 8.9).
  const target = (end: 'lowest' | 'highest'): Condition[] => {
    if (lexeme.operand !== '') return list('=')
    if (!numbered(core)) {
      reject(
        notation,
        `"${lexeme.text}" with no condition needs a die whose faces run 1 to S (Section 8.9)`,
        lexeme
      )
    }
    return [{ op: '=', value: end === 'lowest' ? 1 : core.sides }]
  }

  switch (lexeme.rule) {
    case 'mod-cap':
      return make({ type: 'cap', conditions: list('>') })
    case 'mod-replace':
      return make({ type: 'replace', rules: replaceRules(notation, lexeme) })
    case 'mod-reroll': {
      const close = lexeme.operand.indexOf('}')
      const limit = lexeme.operand.slice(close + 1)
      return make({
        type: 'reroll',
        conditions: conditions(notation, lexeme.operand.slice(0, close + 1), lexeme, '='),
        once: false,
        ...(limit === '' ? {} : { limit: integer(notation, limit, lexeme) })
      })
    }
    case 'mod-reroll-once':
      return make({ type: 'reroll', conditions: list('='), once: true })
    case 'mod-explode':
      return flagged({ type: 'explode', ...maybeList('=') }, '!')
    case 'mod-explode-once':
      return make({ type: 'explodeOnce', ...maybeList('=') })
    case 'mod-explode-limit': {
      const brace = lexeme.operand.indexOf('{')
      const digits = brace === -1 ? lexeme.operand : lexeme.operand.slice(0, brace)
      return make({
        type: 'explodeLimit',
        limit: integer(notation, digits, lexeme),
        ...(brace === -1
          ? {}
          : { conditions: conditions(notation, lexeme.operand.slice(brace), lexeme, '=') })
      })
    }
    case 'mod-compound':
    case 'mod-penetrate': {
      const type = lexeme.rule === 'mod-compound' ? 'compound' : 'penetrate'
      const flag = type === 'compound' ? '!!' : '!p'
      if (lexeme.operand.startsWith('{')) {
        return make({ type, depth: 0, conditions: list('=') })
      }
      return flagged({ type, depth: count(0) }, flag)
    }
    case 'mod-explode-seq':
      return make({
        type: 'explodeSequence',
        sizes: lexeme.operand
          .slice(1, -1)
          .split(',')
          .map(size => integer(notation, size, lexeme))
      })
    case 'mod-inflation':
      return flagged({ type: 'explodeSequence', sizes: 'inflation' }, '!i')
    case 'mod-reduction':
      return flagged({ type: 'explodeSequence', sizes: 'reduction' }, '!r')
    case 'mod-wild-die':
      return flagged({ type: 'wild' }, 'W')
    case 'mod-unique':
      return flagged(
        {
          type: 'unique',
          except:
            lexeme.operand === ''
              ? []
              : lexeme.operand
                  .slice(1, -1)
                  .split(',')
                  .map(v => integer(notation, v, lexeme))
        },
        'U'
      )
    case 'mod-drop-lowest':
      return make({ type: 'drop', end: 'lowest', count: count(1) })
    case 'mod-drop-highest':
      return make({ type: 'drop', end: 'highest', count: count(1) })
    case 'mod-drop-conditional':
      return make({ type: 'dropWhere', conditions: list('=') })
    case 'mod-keep':
      return make({ type: 'keep', end: 'highest', count: count(1) })
    case 'mod-keep-lowest':
      return make({ type: 'keep', end: 'lowest', count: count(1) })
    case 'mod-keep-middle':
      return make({ type: 'keepMiddle', count: count(1) })
    case 'mod-count':
      return make({ type: 'count', conditions: list('=') })
    case 'mod-count-successes': {
      const [n, b] = lexeme.operand
        .slice(1, -1)
        .split(',')
        .map(v => integer(notation, v, lexeme))
      return make({
        type: 'count',
        conditions: [
          { op: '>=', value: n ?? 0 },
          ...(b === undefined ? [] : [{ op: '<=' as const, value: b }])
        ]
      })
    }
    case 'mod-count-failures':
      return make({
        type: 'count',
        conditions: [{ op: '<=', value: integer(notation, lexeme.operand.slice(1, -1), lexeme) }]
      })
    case 'mod-subtract-failures':
      return make({ type: 'subtractFailures', conditions: list('=') })
    case 'mod-deduct-failures':
      return make({ type: 'deductFailures', conditions: list('=') })
    case 'mod-coin-call':
      return make({ type: 'count', conditions: [{ op: '=', value: count(1) }] })
    case 'mod-margin-of-success':
      return make({
        type: 'margin',
        target: integer(notation, lexeme.operand.slice(1, -1), lexeme)
      })
    case 'mod-margin-below':
      return make({
        type: 'marginBelow',
        target: integer(notation, lexeme.operand.replace(/[{}<=]/g, ''), lexeme)
      })
    case 'mod-sort':
      return flagged(
        { type: 'sort', order: lexeme.literal.toLowerCase() === 'sd' ? 'descending' : 'ascending' },
        lexeme.literal.toLowerCase()
      )
    case 'alt-drop':
      return make({
        type: 'drop',
        end: ['dh', 'ph'].includes(lexeme.literal.toLowerCase()) ? 'highest' : 'lowest',
        count: count(1)
      })
    case 'alt-reroll':
      return make({
        type: 'reroll',
        conditions: target('lowest'),
        once: lexeme.literal.toLowerCase() === 'r'
      })
    case 'alt-x': {
      if (lexeme.operand === '') {
        if (!numbered(core)) target('highest')
        return { type: 'explode', ...base, flag: '!' }
      }
      const parsed = list('=')
      exactFace(notation, core, parsed, lexeme)
      return make({ type: 'explode', conditions: parsed })
    }
    case 'alt-x-once': {
      if (lexeme.operand === '') {
        if (!numbered(core)) target('highest')
        return make({ type: 'explodeOnce' })
      }
      const parsed = list('=')
      exactFace(notation, core, parsed, lexeme)
      return make({ type: 'explodeOnce', conditions: parsed })
    }
    case 'alt-x-limit': {
      const match = /^([0-9]+)(.*)$/.exec(lexeme.operand)
      return make({
        type: 'explodeLimit',
        limit: integer(notation, match?.[1] ?? '', lexeme),
        conditions: conditions(notation, match?.[2] ?? '', lexeme, '=')
      })
    }
    case 'alt-clamp':
      return make({
        type: 'cap',
        conditions: [
          {
            op: lexeme.literal.toLowerCase().startsWith('mi') ? '<' : '>',
            value: integer(notation, lexeme.operand, lexeme)
          }
        ]
      })
    case 'alt-count': {
      const literal = lexeme.literal.toLowerCase()
      return make({ type: 'count', conditions: target(literal === 'cs' ? 'highest' : 'lowest') })
    }
    case 'alt-deduct': {
      const parsed = target('lowest')
      // Beside a `cs`, `df` takes failures off the count: a botch threshold (Section 8.9).
      return make({ type: hasCs ? 'count' : 'deductFailures', conditions: parsed })
    }
    case 'alt-parity': {
      if (!numbered(core)) {
        reject(
          notation,
          `"${lexeme.text}" needs a die whose faces run 1 to S (Section 8.9)`,
          lexeme
        )
      }
      if (core.sides > 100) {
        reject(
          notation,
          `"${lexeme.text}" lists every face, so a die may have at most 100 (Section 8.9)`,
          lexeme
        )
      }
      const first = lexeme.literal.toLowerCase() === 'even' ? 2 : 1
      const faces = Array.from({ length: core.sides }, (_, i) => i + 1).filter(
        f => f % 2 === first % 2
      )
      return make({ type: 'count', conditions: faces.map(value => ({ op: '=', value })) })
    }
    case 'alt-ms': {
      const parsed = list('=')
      const [condition] = parsed
      if (condition === undefined) return reject(notation, 'A margin needs a target', lexeme)
      const below = condition.op === '<' || condition.op === '<='
      return make({ type: below ? 'marginBelow' : 'margin', target: condition.value })
    }
    case 'alt-sf':
      return make({ type: 'subtractFailures', conditions: target('lowest') })
    case 'alt-reroll-once':
      return make({ type: 'reroll', conditions: target('lowest'), once: true })
    case 'alt-e':
    case 'alt-explode-compare': {
      const parsed = list('=')
      exactFace(notation, core, parsed, lexeme)
      return make({ type: 'explode', conditions: parsed })
    }
    case 'alt-ra': {
      const parsed = list('=')
      exactFace(notation, core, parsed, lexeme)
      return make({ type: 'explodeLimit', limit: 1, conditions: parsed })
    }
    case 'alt-compound-compare': {
      const parsed = list('=')
      exactFace(notation, core, parsed, lexeme)
      return make({ type: 'compound', depth: 0, conditions: parsed })
    }
    case 'alt-penetrate-compare': {
      const parsed = list('=')
      exactFace(notation, core, parsed, lexeme)
      return make({ type: 'penetrate', depth: 0, conditions: parsed })
    }
    case 'alt-drop-match':
      return make({ type: 'dropWhere', conditions: list('=') })
    case 'alt-sort':
      return flagged({ type: 'sort', order: 'ascending' }, 'sa')
    case 'alt-target':
      return make({
        type: 'count',
        conditions: [
          {
            op: lexeme.literal as Comparator,
            value: integer(notation, lexeme.operand, lexeme)
          }
        ]
      })
    default:
      return reject(notation, `"${lexeme.text}" is not a modifier (Section 8.3)`, lexeme)
  }
}

/** An explosion spelling with an exact face names a face of the die (Section 8.9). */
function exactFace(notation: string, core: DieCore, list: readonly Condition[], span: Span): void {
  if (!numbered(core)) return
  for (const condition of list) {
    if (condition.op === '=' && (condition.value < 1 || condition.value > core.sides)) {
      reject(
        notation,
        `An explosion on an exact face names a face from 1 to ${core.sides}, not ${condition.value} (Section 8.9)`,
        span
      )
    }
  }
}

function replaceRules(notation: string, lexeme: Lexeme): { from: Condition; to: number }[] {
  return lexeme.operand
    .slice(1, -1)
    .split(',')
    .map(rule => {
      const [from = '', to = ''] = rule.split(/=(?=[0-9]+$)/)
      const [condition] = conditions(notation, from, lexeme, '=')
      if (condition === undefined) return reject(notation, `"${rule}" is not a replacement`, lexeme)
      return { from: condition, to: integer(notation, to, lexeme) }
    })
}
