// The RDN lexer, driven by the lexicon that @randsum/notation-spec publishes
// (src/core/lexicon.generated.ts). Every token, its operand and the rules that
// settle overlaps come from that file, so this one holds only the state machine:
// what may follow what (Section 8.3, P4) and where whitespace may fall (8.2).
import { NotationParseError } from '../errors'
import { disallowedInText, loneSurrogateAt } from '../notation/text'
import { LEXICON } from './lexicon.generated'
import type { LexiconToken, TokenKind } from './lexiconTypes'

export interface Token {
  /** The lexicon rule (`mod-keep`, `standard-die`, `add-op`), or `number`. */
  readonly rule: string
  readonly kind: TokenKind | 'number'
  /** The feature the token spells (Appendix C), as the lexicon names it. */
  readonly feature: string
  /** The literal matched, in the lexicon's spelling (`KH`, `!!`, `dl`). */
  readonly literal: string
  /** The operand written after the literal, as written. */
  readonly operand: string
  /** A die token's quantity, as written (1 when it is left out). */
  readonly quantity?: number
  /** The whole token as written. */
  readonly text: string
  /** Offsets into the notation as given (before trimming). */
  readonly start: number
  readonly end: number
  /** Whether whitespace comes right before the token. */
  readonly spaced: boolean
}

/** What the lexer expects next. */
type State =
  /** An operand: a die, a number, a sign, `(` or `{`. */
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
    new RegExp(`^(?:${operand.pattern})`, 'iu')
  ])
)

const DIE_TOKENS = LEXICON.tokens.filter(t => t.kind === 'die')
const SUFFIX_KINDS: ReadonlySet<TokenKind> = new Set([
  'modifier',
  'alternative',
  'directive',
  'annotation'
])
const OPENERS = new Set(['(', '{'])
const CLOSERS = new Set([')', '}', ','])
const REPEAT_TAIL = /^(?:x[1-9][0-9]*)*$/i
const QUANTITY = /^[1-9][0-9]*/
const NUMBER = /^[0-9]+/

/** The input's length limit, a guard against pathological input (Section 13.1). */
export const MAX_NOTATION_LENGTH = 1000

interface Match {
  readonly token: LexiconToken
  readonly literal: string
  readonly operand: string
}

/** The longest token at `rest` among `candidates`; the first listed wins a tie. */
/** Lowercases the ASCII letters only: notation takes no Unicode case mapping (Section 8.1). */
function asciiLower(text: string): string {
  return text.replace(/[A-Z]/g, c => String.fromCharCode(c.charCodeAt(0) + 32))
}

function longest(
  rest: string,
  candidates: readonly LexiconToken[],
  previousDie: string | undefined
): Match | undefined {
  const lower = asciiLower(rest)
  const best: { length: number; match: Match | undefined } = { length: 0, match: undefined }
  for (const token of candidates) {
    if (token.after !== undefined && !token.after.includes(previousDie ?? '')) continue
    for (const literal of token.literals) {
      if (!lower.startsWith(asciiLower(literal))) continue
      const tail = rest.slice(literal.length)
      const lowerTail = asciiLower(tail)
      if (token.notBefore?.some(n => lowerTail.startsWith(asciiLower(n))) === true) continue
      const operand = PATTERNS.get(token.operand)?.exec(tail)?.[0]
      if (operand === undefined) continue
      const length = literal.length + operand.length
      if (token.trailing === true && !REPEAT_TAIL.test(rest.slice(length))) continue
      if (length > best.length) {
        best.length = length
        best.match = { token, literal, operand }
      }
    }
  }
  return best.match
}

function candidatesFor(state: Exclude<State, 'operand'>): readonly LexiconToken[] {
  return LEXICON.tokens.filter(t => {
    if (t.kind === 'die') return false
    if (t.kind === 'operator') return true
    if (t.kind === 'group') return t.literals.some(l => CLOSERS.has(l))
    if (t.rule === 'repeat') return true
    if (state === 'value') return t.kind === 'annotation'
    return SUFFIX_KINDS.has(t.kind)
  })
}

const AFTER: Readonly<Record<Exclude<State, 'operand'>, readonly LexiconToken[]>> = {
  die: candidatesFor('die'),
  value: candidatesFor('value'),
  group: candidatesFor('group')
}
const OPERAND_TOKENS = LEXICON.tokens.filter(
  t => t.rule === 'add-op' || (t.kind === 'group' && t.literals.some(l => OPENERS.has(l)))
)

function fail(notation: string, at: number, reason: string): never {
  throw new NotationParseError(notation, reason, undefined, { notation, position: at })
}

/**
 * Splits notation into tokens. Leading and trailing whitespace is ignored
 * (Section 8.2); where else whitespace may fall is the parser's to judge, from
 * each token's `spaced`.
 */
export function lex(notation: string): readonly Token[] {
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
  const tokens: Token[] = []
  const cursor = { at: 0, state: 'operand' as State, die: undefined as string | undefined }
  while (cursor.at < end) {
    const spaceStart = cursor.at
    while (cursor.at < end && WHITESPACE.has(notation[cursor.at] ?? '')) cursor.at += 1
    const spaced = cursor.at > spaceStart && tokens.length > 0
    const rest = notation.slice(cursor.at, end)
    const token =
      cursor.state === 'operand'
        ? operandToken(rest, cursor.at, spaced)
        : suffixToken(rest, cursor.at, spaced, cursor.state, cursor.die)
    if (token === undefined) textError(notation, rest, cursor.at)
    if (token === undefined) {
      fail(notation, cursor.at, `Unexpected "${[...rest][0] ?? ''}" at position ${cursor.at}`)
    }
    tokens.push(token)
    cursor.at = token.end
    cursor.state = nextState(token, cursor.state)
    if (token.kind === 'die') cursor.die = token.rule
    else if (cursor.state === 'operand') cursor.die = undefined
  }
  return tokens
}

/**
 * Annotation and face text may hold only the code points Section 8 allows. When a
 * token fails on one, the error names it, at its own position.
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

function operandToken(rest: string, at: number, spaced: boolean): Token | undefined {
  const quantity = QUANTITY.exec(rest)?.[0] ?? ''
  const die = longest(rest.slice(quantity.length), DIE_TOKENS, undefined)
  if (die !== undefined) {
    const text = rest.slice(0, quantity.length + die.literal.length + die.operand.length)
    return {
      ...fromMatch(die, text, at, spaced),
      quantity: quantity === '' ? 1 : Number(quantity)
    }
  }
  const number = NUMBER.exec(rest)?.[0]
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
  const opener = longest(rest, OPERAND_TOKENS, undefined)
  return opener === undefined ? undefined : fromMatch(opener, rest.slice(0, 1), at, spaced)
}

function suffixToken(
  rest: string,
  at: number,
  spaced: boolean,
  state: Exclude<State, 'operand'>,
  die: string | undefined
): Token | undefined {
  const match = longest(rest, AFTER[state], state === 'die' ? die : undefined)
  if (match === undefined) return undefined
  const length = match.token.kind === 'group' ? 1 : match.literal.length + match.operand.length
  // A literal with no operand that reads two ways before some text (`!!s{`, `!s{`,
  // P3) is an error there.
  const after = asciiLower(rest.slice(length))
  if (
    match.operand === '' &&
    match.token.rejectBefore?.some(r => after.startsWith(asciiLower(r))) === true
  ) {
    return undefined
  }
  return fromMatch(match, rest.slice(0, length), at, spaced)
}

function fromMatch(match: Match, text: string, at: number, spaced: boolean): Token {
  const literal = match.token.kind === 'group' ? text : match.literal
  return {
    rule: match.token.rule,
    kind: match.token.kind,
    feature: match.token.feature,
    literal,
    operand: match.token.kind === 'group' ? '' : match.operand,
    text,
    start: at,
    end: at + text.length,
    spaced
  }
}

function nextState(token: Token, state: State): State {
  if (token.kind === 'die') return 'die'
  if (token.kind === 'number') return 'value'
  if (token.kind === 'group') {
    if (token.literal === ')') return 'value'
    if (token.literal === '}') return 'group'
    return 'operand'
  }
  if (token.kind === 'operator') return token.rule === 'mod-multiply-total' ? 'value' : 'operand'
  return state
}
