// The RDN lexer, driven by the lexicon that @randsum/notation-spec publishes
// (src/core/lexicon.generated.ts). Every lexeme, its operand and the rules that
// settle overlaps come from that file, so this one holds only the state machine:
// what may follow what (Section 8.3, P4) and where whitespace may fall (8.2).
import { NotationParseError } from '../errors'
import { disallowedInText, loneSurrogateAt } from '../notation/text'
import { LEXICON } from './lexicon.generated'
import type { LexiconEntry, LexemeKind } from './lexiconTypes'

export interface Lexeme {
  /** The lexicon rule (`mod-keep`, `standard-die`, `add-op`), or `number`. */
  readonly rule: string
  readonly kind: LexemeKind | 'number'
  /** The feature the lexeme spells (Appendix C), as the lexicon names it. */
  readonly feature: string
  /** The literal matched, in the lexicon's spelling (`KH`, `!!`, `dl`). */
  readonly literal: string
  /** The operand written after the literal, as written. */
  readonly operand: string
  /** A die lexeme's quantity, as written (1 when it is left out). */
  readonly quantity?: number
  /** The whole lexeme as written. */
  readonly text: string
  /** Offsets into the notation as given (before trimming). */
  readonly start: number
  readonly end: number
  /** Whether whitespace comes right before the lexeme. */
  readonly spaced: boolean
}

/** What the lexer expects next. */
type State =
  /** An operand: a die, a number, a sign, a function, `(` or `{`. */
  | 'operand'
  /** After a die expression: modifiers, an annotation, an operator, a close or a repeat. */
  | 'die'
  /** After a number or `)`: an operator, a close or a repeat (and, after a number, an annotation). */
  | 'value'
  /** After a pool group's `}`: its modifiers, an operator, a close or a repeat. */
  | 'group'

const WHITESPACE = new Set(LEXICON.whitespace)

const PATTERNS: ReadonlyMap<string, RegExp> = new Map(
  Object.entries(LEXICON.operands).map(([name, operand]) => [
    name,
    new RegExp(`(?:${operand.pattern})`, 'iuy')
  ])
)

const DIE_ENTRIES = LEXICON.lexemes.filter(t => t.kind === 'die')
const SUFFIX_KINDS: ReadonlySet<LexemeKind> = new Set([
  'modifier',
  'alternative',
  'directive',
  'annotation'
])
const OPENERS = new Set(['(', '{'])
const CLOSERS = new Set([')', '}', ','])
const REPEAT_TAIL = /^(?:x[1-9][0-9]*)*$/i
const QUANTITY = /[1-9][0-9]*/y
const NUMBER = /[0-9]+/y

/** The input's length limit, a guard against pathological input (Section 13.1). */
export const MAX_NOTATION_LENGTH = 1000

interface Match {
  readonly lexeme: LexiconEntry
  readonly literal: string
  readonly operand: string
}

/** Lowercases the ASCII letters only: notation takes no Unicode case mapping (Section 8.1). */
function asciiLower(text: string): string {
  return text.replace(/[A-Z]/g, c => String.fromCharCode(c.charCodeAt(0) + 32))
}

/** A lexicon lexeme with its spellings lowercased and its operand compiled, once. */
interface Candidate {
  readonly lexeme: LexiconEntry
  readonly literals: readonly { readonly written: string; readonly lower: string }[]
  readonly pattern: RegExp | undefined
  readonly notBefore: readonly string[]
}

const CANDIDATES: ReadonlyMap<LexiconEntry, Candidate> = new Map(
  LEXICON.lexemes.map(lexeme => [
    lexeme,
    {
      lexeme,
      literals: lexeme.literals.map(written => ({ written, lower: asciiLower(written) })),
      pattern: PATTERNS.get(lexeme.operand),
      notBefore: (lexeme.notBefore ?? []).map(asciiLower)
    }
  ])
)

function candidates(lexemes: readonly LexiconEntry[]): readonly Candidate[] {
  return lexemes.flatMap(t => CANDIDATES.get(t) ?? [])
}

/** The notation up to its trailing whitespace, and the same lowercased once. */
interface Input {
  readonly text: string
  readonly lower: string
}

/** What a sticky pattern matches at `at`, or undefined. */
function sticky(pattern: RegExp, text: string, at: number): string | undefined {
  pattern.lastIndex = at
  return pattern.exec(text)?.[0]
}

/**
 * The longest lexeme at `at` among `candidates`; the first listed wins a tie.
 * `lower` is the whole notation lowercased once, so no position lowercases again.
 */
function longest(
  input: Input,
  at: number,
  options: readonly Candidate[],
  previousDie: string | undefined
): Match | undefined {
  const { text, lower } = input
  const best: { length: number; match: Match | undefined } = { length: 0, match: undefined }
  for (const { lexeme, literals, pattern, notBefore } of options) {
    if (lexeme.after !== undefined && !lexeme.after.includes(previousDie ?? '')) continue
    if (pattern === undefined) continue
    for (const literal of literals) {
      if (!lower.startsWith(literal.lower, at)) continue
      const tail = at + literal.lower.length
      if (notBefore.some(n => lower.startsWith(n, tail))) continue
      const operand = sticky(pattern, text, tail)
      if (operand === undefined) continue
      const length = literal.lower.length + operand.length
      if (lexeme.trailing === true && !REPEAT_TAIL.test(text.slice(at + length))) continue
      if (length > best.length) {
        best.length = length
        best.match = { lexeme, literal: literal.written, operand }
      }
    }
  }
  return best.match
}

function candidatesFor(state: Exclude<State, 'operand'>): readonly LexiconEntry[] {
  return LEXICON.lexemes.filter(t => {
    if (t.kind === 'die') return false
    if (t.kind === 'operator') return true
    if (t.kind === 'group') return t.literals.some(l => CLOSERS.has(l))
    if (t.rule === 'repeat') return true
    if (state === 'value') return t.kind === 'annotation'
    return SUFFIX_KINDS.has(t.kind)
  })
}

const AFTER: Readonly<Record<Exclude<State, 'operand'>, readonly Candidate[]>> = {
  die: candidates(candidatesFor('die')),
  value: candidates(candidatesFor('value')),
  group: candidates(candidatesFor('group'))
}
const OPERAND_ENTRIES = candidates(
  LEXICON.lexemes.filter(
    t =>
      t.rule === 'add-op' ||
      t.kind === 'function' ||
      (t.kind === 'group' && t.literals.some(l => OPENERS.has(l)))
  )
)
const DIE_CANDIDATES = candidates(DIE_ENTRIES)

function fail(notation: string, at: number, reason: string): never {
  throw new NotationParseError(notation, reason, undefined, { notation, position: at })
}

/**
 * Splits notation into lexemes. Leading and trailing whitespace is ignored
 * (Section 8.2); where else whitespace may fall is the parser's to judge, from
 * each lexeme's `spaced`.
 */
export function lex(notation: string): readonly Lexeme[] {
  if (!notation.isWellFormed()) {
    fail(
      notation,
      loneSurrogateAt(notation),
      'Notation must be well-formed Unicode text (Section 8)'
    )
  }
  const end = lastNonSpace(notation)
  // Whitespace at either end is not part of the notation, so it does not count.
  const start = leadingSpace(notation, end)
  if (end - start > MAX_NOTATION_LENGTH) {
    fail(
      notation,
      start + MAX_NOTATION_LENGTH,
      `Notation is longer than ${MAX_NOTATION_LENGTH} characters`
    )
  }
  const lexemes: Lexeme[] = []
  const text = notation.slice(0, end)
  const input: Input = { text, lower: asciiLower(text) }
  const cursor = { at: 0, state: 'operand' as State, die: undefined as string | undefined }
  while (cursor.at < end) {
    const spaceStart = cursor.at
    while (cursor.at < end && WHITESPACE.has(notation[cursor.at] ?? '')) cursor.at += 1
    const spaced = cursor.at > spaceStart && lexemes.length > 0
    const lexeme =
      cursor.state === 'operand'
        ? operandLexeme(input, cursor.at, spaced)
        : suffixLexeme(input, cursor.at, spaced, cursor.state, cursor.die)
    if (lexeme === undefined) {
      const rest = text.slice(cursor.at)
      textError(notation, rest, cursor.at)
      fail(notation, cursor.at, `Unexpected "${[...rest][0] ?? ''}" at position ${cursor.at}`)
    }
    lexemes.push(lexeme)
    cursor.at = lexeme.end
    cursor.state = nextState(lexeme, cursor.state)
    if (lexeme.kind === 'die') cursor.die = lexeme.rule
    else if (cursor.state === 'operand') cursor.die = undefined
  }
  return lexemes
}

/**
 * Annotation and face text may hold only the code points Section 8 allows. When a
 * lexeme fails on one, the error names it, at its own position.
 */
function textError(notation: string, rest: string, at: number): void {
  const opener = /^(?:[1-9][0-9]*)?(?:d\{|\[)/i.exec(rest)?.[0]
  if (opener === undefined) return
  const close = opener.endsWith('[') ? ']' : '}'
  const end = rest.indexOf(close, opener.length)
  const body = rest.slice(opener.length, end < 0 ? undefined : end)
  const index = disallowedInText(body)
  if (index < 0) return
  const kind = close === ']' ? 'Annotation' : 'Face'
  const point = body.codePointAt(index) ?? 0
  const name = `U+${point.toString(16).toUpperCase().padStart(4, '0')}`
  fail(notation, at + opener.length + index, `${kind} text cannot hold ${name} (Section 8)`)
}

function leadingSpace(notation: string, end: number): number {
  const state = { at: 0 }
  while (state.at < end && WHITESPACE.has(notation[state.at] ?? '')) state.at += 1
  return state.at
}

function lastNonSpace(notation: string): number {
  const state = { end: notation.length }
  while (state.end > 0 && WHITESPACE.has(notation[state.end - 1] ?? '')) state.end -= 1
  return state.end
}

function operandLexeme(input: Input, at: number, spaced: boolean): Lexeme | undefined {
  const { text } = input
  const quantity = sticky(QUANTITY, text, at) ?? ''
  const die = longest(input, at + quantity.length, DIE_CANDIDATES, undefined)
  if (die !== undefined) {
    const length = quantity.length + die.literal.length + die.operand.length
    return {
      ...fromMatch(die, text.slice(at, at + length), at, spaced),
      quantity: quantity === '' ? 1 : Number(quantity)
    }
  }
  const number = sticky(NUMBER, text, at)
  if (number !== undefined) {
    return {
      rule: 'number',
      kind: 'number',
      feature: 'Number',
      literal: '',
      operand: number,
      text: number,
      start: at,
      end: at + number.length,
      spaced
    }
  }
  const opener = longest(input, at, OPERAND_ENTRIES, undefined)
  if (opener === undefined) return undefined
  // A function is its name and `(` (Section 5.4); a sign or an opener is one character.
  const length = opener.lexeme.kind === 'function' ? opener.literal.length + 1 : 1
  return fromMatch(opener, text.slice(at, at + length), at, spaced)
}

function suffixLexeme(
  input: Input,
  at: number,
  spaced: boolean,
  state: Exclude<State, 'operand'>,
  die: string | undefined
): Lexeme | undefined {
  const match = longest(input, at, AFTER[state], state === 'die' ? die : undefined)
  if (match === undefined) return undefined
  const length = match.lexeme.kind === 'group' ? 1 : match.literal.length + match.operand.length
  // A literal with no operand that reads two ways before some text (`!!s{`, `!s{`,
  // P3) is an error there.
  if (
    match.operand === '' &&
    match.lexeme.rejectBefore?.some(r => input.lower.startsWith(asciiLower(r), at + length)) ===
      true
  ) {
    return undefined
  }
  return fromMatch(match, input.text.slice(at, at + length), at, spaced)
}

function fromMatch(match: Match, text: string, at: number, spaced: boolean): Lexeme {
  const literal = match.lexeme.kind === 'group' ? text : match.literal
  return {
    rule: match.lexeme.rule,
    kind: match.lexeme.kind,
    feature: match.lexeme.feature,
    literal,
    operand: match.lexeme.kind === 'group' ? '' : match.operand,
    text,
    start: at,
    end: at + text.length,
    spaced
  }
}

function nextState(lexeme: Lexeme, state: State): State {
  if (lexeme.kind === 'die') return 'die'
  if (lexeme.kind === 'number') return 'value'
  if (lexeme.kind === 'group') {
    if (lexeme.literal === ')') return 'value'
    if (lexeme.literal === '}') return 'group'
    return 'operand'
  }
  if (lexeme.kind === 'operator' || lexeme.kind === 'function') return 'operand'
  return state
}
