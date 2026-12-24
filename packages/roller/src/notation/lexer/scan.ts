import type { FoundryForm } from './foundry'
import { scanFoundryAt } from './foundry'
import type { PoolKind, TokenCategory } from './specs'
import { MODIFIER_SPECS, POOL_SPECS } from './specs'

/**
 * What a lexeme is. Beside die expressions (`pool`, `modifier`, `annotation`) and
 * repeats, RDN 0.11.0 arithmetic has its own lexemes (Section 8.7): an `operator`
 * that no number follows (`*` in `2*1d6`, `+` in `1d20 + 5`), a `number` where an
 * operand is expected (`3` in `3+1d6`), parentheses and pool-group braces
 * (`open`, `close`), the group's `separator` (`,`) and `space` around them.
 */
export type LexemeRole =
  | 'pool'
  | 'modifier'
  | 'annotation'
  | 'repeat'
  | 'operator'
  | 'number'
  | 'open'
  | 'close'
  | 'separator'
  | 'space'
  | 'unknown'

/** A positioned lexical lexeme. Roles above `unknown` tile the notation string. */
export interface Lexeme {
  readonly text: string
  readonly key: string
  readonly category: TokenCategory
  readonly start: number
  readonly end: number
  readonly role: LexemeRole
  /** Present when role === 'pool'. */
  readonly poolKind?: PoolKind
  /** Leading arithmetic sign for a pool ('' for the first / unsigned pool). */
  readonly sign?: '+' | '-' | ''
  /** Present on a Foundry VTT spelling (`kh` aside): the form parseNotation rewrites to RDN. */
  readonly foundry?: FoundryForm
}

interface PoolMatch {
  readonly text: string // includes any leading sign
  readonly key: string
  readonly kind: PoolKind
  readonly sign: '+' | '-' | ''
  readonly end: number
}

/**
 * Try to read a die-pool head at `pos`. A pool is only valid at a boundary: the
 * start of the string (`isStart`), or after a `+`/`-` sign that introduces an
 * additional pool. Special dice are probed before the standard NdS form.
 */
function scanPoolAt(input: string, pos: number, isStart: boolean): PoolMatch | null {
  const first = input[pos]
  const signed = first === '+' || first === '-'
  if (!signed && !isStart) return null
  const sign: '+' | '-' | '' = signed ? first : ''
  const bodyStart = signed ? pos + 1 : pos

  for (const spec of POOL_SPECS) {
    spec.matcher.lastIndex = bodyStart
    const m = spec.matcher.exec(input)
    if (m?.index === bodyStart) {
      const end = spec.matcher.lastIndex
      return { text: input.slice(pos, end), key: spec.key, kind: spec.kind, sign, end }
    }
  }
  return null
}

interface ModifierMatch {
  readonly text: string
  readonly key: string
  readonly category: TokenCategory
  readonly end: number
}

function scanModifierAt(input: string, pos: number): ModifierMatch | null {
  for (const spec of MODIFIER_SPECS) {
    spec.matcher.lastIndex = pos
    const m = spec.matcher.exec(input)
    if (m?.index === pos) {
      return { text: m[0], key: spec.key, category: spec.category, end: spec.matcher.lastIndex }
    }
  }
  return null
}

const REPEAT_MATCHER = /[Xx][1-9]\d*/y

/**
 * Memo for annotation scanning: once no ']' exists at or beyond a position,
 * none exists at any later position either, so failed searches never repeat.
 */
interface AnnotationScanState {
  noCloseBracketFrom: number
}

/**
 * Linear-time annotation matcher, replacing the sticky regex /\[[^\]]+\]/y.
 * That regex cost O(remaining) per failed attempt (greedy [^\]]+ run plus
 * backtrack), which an all-'[' input turned into O(n^2) across the scan — a
 * real DoS on the unguarded tokenize subpath (CodeQL js/polynomial-redos).
 * indexOf is linear per call and the memo bounds total search work to one
 * pass, keeping the whole scan O(n). Semantics are identical: the first ']'
 * closes the annotation, and at least one content character is required.
 */
function matchAnnotationAt(input: string, pos: number, state: AnnotationScanState): string | null {
  if (input.charCodeAt(pos) !== 91 /* '[' */) return null
  if (pos >= state.noCloseBracketFrom) return null
  const close = input.indexOf(']', pos + 1)
  if (close === -1) {
    state.noCloseBracketFrom = pos
    return null
  }
  if (close === pos + 1) return null
  return input.slice(pos, close + 1)
}

function matchAt(matcher: RegExp, input: string, pos: number): string | null {
  matcher.lastIndex = pos
  const m = matcher.exec(input)
  return m?.index === pos ? m[0] : null
}

function appendUnknown(lexemes: Lexeme[], char: string, cursor: number): void {
  const last = lexemes[lexemes.length - 1]
  if (last?.role === 'unknown') {
    lexemes[lexemes.length - 1] = { ...last, text: last.text + char, end: cursor + 1 }
  } else {
    lexemes.push({
      text: char,
      key: 'unknown',
      category: 'unknown',
      start: cursor,
      end: cursor + 1,
      role: 'unknown'
    })
  }
}

/**
 * Advance the cursor by exactly one lexeme, pushing it onto `lexemes`, and return
 * the new cursor. Every branch consumes at least one character, so the driving
 * loop in `scan` is guaranteed to terminate. This is an ordinary function (not a
 * recursion) precisely so that pathological input — a very long unmatched run, or
 * a very long valid stream — costs stack space O(1) rather than O(length).
 */
const OPERATOR = /\*\*|\*|\/\/|%|\+|-/y
const NUMBER = /\d+/y
const SPACE = /[ \t\r\n]+/y

/** The last lexeme that is not whitespace. */
function lastSignificant(lexemes: readonly Lexeme[]): Lexeme | undefined {
  return lexemes.findLast(t => t.role !== 'space')
}

/**
 * Whether the cursor stands where an operand is expected: at the start, or after
 * an operator, an opening parenthesis or brace, or a group's comma.
 */
function expectsOperand(lexemes: readonly Lexeme[]): boolean {
  const last = lastSignificant(lexemes)
  return (
    last === undefined ||
    last.role === 'operator' ||
    last.role === 'open' ||
    last.role === 'separator'
  )
}

function push(
  lexemes: Lexeme[],
  text: string,
  start: number,
  role: LexemeRole,
  key: string,
  category: TokenCategory
): number {
  lexemes.push({ text, key, category, start, end: start + text.length, role })
  return start + text.length
}

/** What may start an operand right after an operator: a die, `(`, `{` or whitespace. */
function operandFollows(input: string, pos: number): boolean {
  const next = input[pos]
  return (
    next === '(' ||
    next === '{' ||
    (next !== undefined && /[ \t\r\n]/.test(next)) ||
    scanPoolAt(input, pos, true) !== null
  )
}

function scanStep(
  input: string,
  cursor: number,
  lexemes: Lexeme[],
  annotationState: AnnotationScanState
): number {
  const space = matchAt(SPACE, input, cursor)
  if (space) return push(lexemes, space, cursor, 'space', ' ', 'Special')

  const operand = expectsOperand(lexemes)
  const char = input[cursor]
  if (operand) {
    // An operand: a die (a sign before it only where an expression starts, as
    // in `-1d6`), a parenthesis, a pool group, a number, or a unary sign.
    const signAfterOperator =
      lastSignificant(lexemes)?.role === 'operator' && /^[+-]$/.test(char ?? '')
    const pool = signAfterOperator ? null : scanPoolAt(input, cursor, true)
    if (pool) {
      lexemes.push({
        text: pool.text,
        key: pool.kind === 'standard' ? 'xDN' : pool.key,
        category: pool.kind === 'standard' ? 'Core' : 'Special',
        start: cursor,
        end: pool.end,
        role: 'pool',
        poolKind: pool.kind,
        sign: pool.sign
      })
      return pool.end
    }
    if (char === '(') return push(lexemes, char, cursor, 'open', '(', 'Scale')
    if (char === '{') return push(lexemes, char, cursor, 'open', '{', 'Filter')
    const number = matchAt(NUMBER, input, cursor)
    if (number) return push(lexemes, number, cursor, 'number', 'N', 'Scale')
    // A unary sign opens an expression; it never follows another operator (RDN 8.7),
    // with or without whitespace between them.
    if (char === '+' || char === '-') {
      if (signAfterOperator) {
        appendUnknown(lexemes, char, cursor)
        return cursor + 1
      }
      return push(lexemes, char, cursor, 'operator', char, 'Scale')
    }
  } else {
    const nextIsSign = char === '+' || char === '-'
    const pool = nextIsSign ? scanPoolAt(input, cursor, false) : null
    if (pool) {
      lexemes.push({
        text: pool.text,
        key: pool.kind === 'standard' ? 'xDN' : pool.key,
        category: pool.kind === 'standard' ? 'Core' : 'Special',
        start: cursor,
        end: pool.end,
        role: 'pool',
        poolKind: pool.kind,
        sign: pool.sign
      })
      return pool.end
    }
    // An operator before a die, a parenthesis, a brace or whitespace stands alone;
    // one before digits is read below as the arithmetic modifier it spells (`+3`).
    const operator = matchAt(OPERATOR, input, cursor)
    if (operator && operandFollows(input, cursor + operator.length)) {
      return push(lexemes, operator, cursor, 'operator', operator, 'Scale')
    }
    if (char === ')') return push(lexemes, char, cursor, 'close', ')', 'Scale')
    if (char === '}') return push(lexemes, char, cursor, 'close', '}', 'Filter')
    if (char === ',') return push(lexemes, char, cursor, 'separator', ',', 'Filter')
  }

  const mod = scanModifierAt(input, cursor)
  if (mod) {
    lexemes.push({
      text: mod.text,
      key: mod.key,
      category: mod.category,
      start: cursor,
      end: mod.end,
      role: 'modifier'
    })
    return mod.end
  }

  const foundry = scanFoundryAt(input, cursor)
  if (foundry) {
    lexemes.push({
      text: foundry.text,
      key: foundry.docKey,
      category: foundry.category,
      start: cursor,
      end: foundry.end,
      role: 'modifier',
      foundry: foundry.form
    })
    return foundry.end
  }

  const repeat = matchAt(REPEAT_MATCHER, input, cursor)
  if (repeat) {
    lexemes.push({
      text: repeat,
      key: 'xN',
      category: 'Special',
      start: cursor,
      end: cursor + repeat.length,
      role: 'repeat'
    })
    return cursor + repeat.length
  }

  const annotation = matchAnnotationAt(input, cursor, annotationState)
  if (annotation) {
    lexemes.push({
      text: annotation,
      key: 'label',
      category: 'Special',
      start: cursor,
      end: cursor + annotation.length,
      role: 'annotation'
    })
    return cursor + annotation.length
  }

  appendUnknown(lexemes, input[cursor] ?? '', cursor)
  return cursor + 1
}

/**
 * Pure lexical scan: one left-to-right cursor pass producing positioned lexemes.
 * Structure is NOT enforced here (a leading modifier, a pool mid-stream, etc. are
 * tokenized as they lie) — this is the raw stream `tokenize` exposes. Structural
 * validity is layered on top by `parseNotation`.
 *
 * The pass is an iterative loop (not per-lexeme/per-char recursion) so that
 * arbitrarily long input — the `tokenize` subpath is unguarded by the 1000-char
 * gate — cannot overflow the call stack.
 */
export function scan(input: string): readonly Lexeme[] {
  if (input.length === 0) return []
  const lexemes: Lexeme[] = []
  // Mutable cursor held on a const object (the lint rule bans `let` but allows
  // this); every `scanStep` advances it by at least one character, so the loop
  // terminates in O(length) steps with O(1) stack depth.
  const cursor = { pos: 0 }
  const annotationState: AnnotationScanState = { noCloseBracketFrom: Number.POSITIVE_INFINITY }
  while (cursor.pos < input.length) {
    cursor.pos = scanStep(input, cursor.pos, lexemes, annotationState)
  }
  return lexemes
}

/** The RDN modifier lexeme that `text` is in full, or null (used to key a Foundry rewrite). */
export function lexModifier(text: string): { key: string; category: TokenCategory } | null {
  const mod = scanModifierAt(text, 0)
  return mod && mod.end === text.length ? { key: mod.key, category: mod.category } : null
}
