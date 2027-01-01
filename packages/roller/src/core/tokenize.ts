// Notation split into tokens for display, such as a notation field that colours
// each part and explains it on hover. The tokens are the lexer's (so the lexicon
// decides them); each also gets its docs key, its Appendix C category and a
// description. Unlike lex(), tokenize() never throws: whitespace gets tokens of
// its own, and text the lexer cannot read becomes one `unknown` token.
import { NotationParseError } from '../errors'
import type { ParsedNotationOptions } from '../notation/types'
import { optionsToDescription } from './describe'
import { LEXICON } from './lexicon.generated'
import {
  integerDivideText,
  minusText,
  moduloText,
  multiplyText,
  plusText
} from './modifiers/arithmetic'
import { type Lexeme, lex } from './lexer'
import type { ModifierCategory as Verb } from './modifiers/types'
import type { DiceNode } from './ast'
import { optionsOf } from './notation'
import { dieCore, diceModifier } from './parser'

/** A token's category: a modifier's verb (Appendix C), or `Core` and `Special` for dice and syntax. */
export type ModifierCategory = Verb | 'Core' | 'Special'
export type TokenCategory = ModifierCategory | 'unknown'

export interface Token {
  readonly text: string
  /** The key of the token's entry in `@randsum/roller/docs`. */
  readonly key: string
  readonly category: TokenCategory
  readonly start: number
  readonly end: number
  readonly description: string
}

const VERBS: ReadonlyMap<string, string> = new Map(LEXICON.features.map(f => [f.name, f.verb]))

/** The docs key of each lexicon rule, where one rule has one. */
const KEYS: Readonly<Record<string, string>> = {
  'standard-die': 'xDN',
  'custom-faces-die': 'd{...}',
  'draw-die': 'DDN',
  'percentile-die': 'd%',
  'fate-die': 'dF',
  'zero-bias-die': 'zN',
  'coin-die': 'dc',
  'mod-cap': 'C{..}',
  'alt-clamp': 'C{..}',
  'mod-replace': 'V{..}',
  'mod-reroll': 'R{..}',
  'mod-reroll-once': 'ro{..}',
  'alt-reroll-once': 'ro{..}',
  'mod-explode': '!',
  'alt-x': '!',
  'alt-e': '!',
  'alt-explode-compare': '!',
  'mod-explode-once': '!o',
  'alt-x-once': '!o',
  'mod-explode-limit': '!N',
  'alt-x-limit': '!N',
  'alt-ra': '!N',
  'mod-compound': '!!',
  'alt-compound-compare': '!!',
  'mod-penetrate': '!p',
  'alt-penetrate-compare': '!p',
  'mod-explode-seq': '!s{..}',
  'mod-inflation': '!i',
  'mod-reduction': '!r',
  'mod-wild-die': 'W',
  'mod-unique': 'U',
  'mod-drop-lowest': 'L',
  'mod-drop-highest': 'H',
  'mod-drop-conditional': 'D{..}',
  'alt-drop-match': 'D{..}',
  'mod-keep': 'K',
  'mod-keep-lowest': 'K',
  'mod-keep-middle': 'K',
  'mod-count': '#{..}',
  'mod-coin-call': '#{..}',
  'alt-count': '#{..}',
  'alt-parity': '#{..}',
  'alt-target': '#{..}',
  'mod-count-successes': 'S{..}',
  'mod-count-failures': 'F{..}',
  'mod-subtract-failures': 'sf{..}',
  'alt-sf': 'sf{..}',
  'mod-deduct-failures': 'df{..}',
  'alt-deduct': 'df{..}',
  'mod-margin-of-success': 'ms{..}',
  'alt-ms': 'ms{..}',
  'mod-margin-below': 'ms{<..}',
  'mod-sort': 'sort',
  'alt-sort': 'sort',
  repeat: 'xN',
  annotation: 'label',
  number: 'N'
}

function keyOf(token: Lexeme): string {
  if (token.rule === 'alt-drop')
    return ['dh', 'ph'].includes(token.literal.toLowerCase()) ? 'H' : 'L'
  if (token.rule === 'alt-reroll') return token.literal.toLowerCase() === 'rr' ? 'R{..}' : 'ro{..}'
  if (token.rule === 'alt-ms' && token.operand.startsWith('<')) return 'ms{<..}'
  if (token.kind === 'function') return 'floor()'
  if (token.rule === 'div-op') return 'floor()'
  if (token.kind === 'operator') return token.literal
  if (token.literal === '(' || token.literal === ')') return '( )'
  if (token.kind === 'group') return '{ , }'
  return KEYS[token.rule] ?? token.literal
}

function categoryOf(token: Lexeme): ModifierCategory {
  if (token.rule === 'standard-die') return 'Core'
  if (token.kind === 'die') return 'Special'
  if (token.literal === '{' || token.literal === '}' || token.literal === ',') return 'Filter'
  // Arithmetic is no modifier in RDN 1.0, so the lexicon gives it no verb
  if (['group', 'number', 'function', 'operator'].includes(token.kind)) return 'Scale'
  const verb = VERBS.get(token.feature)
  if (verb === undefined) return 'Special'
  return verb === 'None' ? 'Order' : (verb as Verb)
}

/**
 * A die, and a modifier written after it, as an options object. Each token is
 * read on its own, without parsing the whole notation, so tokenize carries the
 * lexer and the modifiers' readers but not the expression parser or its checks.
 */
function optionsAt(pool: string, modifier = ''): ParsedNotationOptions | undefined {
  try {
    const [die, ...rest] = lex(`${pool}${modifier}`)
    if (die === undefined || die.kind !== 'die') return undefined
    const core = dieCore(pool, die)
    // Only a numbered die gives every modifier its range (Sections 4.2, 6.2); a modifier
    // on any other die is explained on the plain die after it. A coin's call is its own.
    const call = rest.every(m => m.rule === 'mod-coin-call')
    if (modifier !== '' && core.type !== 'numbered' && !call) return undefined
    const modifiers = rest.map(m => diceModifier(modifier, core, m, false))
    const node: DiceNode = { type: 'dice', core, modifiers, span: { start: 0, end: pool.length } }
    return optionsOf(node, false, [])
  } catch (error) {
    if (error instanceof NotationParseError) return undefined
    throw error
  }
}

const SPECIAL_DICE: Readonly<Record<string, string>> = {
  'draw-die': 'Draw die',
  'fate-die': 'Fate die',
  'zero-bias-die': 'Zero-bias die',
  'custom-faces-die': 'Custom faces'
}

function unsigned(text: string): string {
  return text.replace(/^[+-]/, '')
}

function describeDie(token: Lexeme): string {
  if (token.rule === 'percentile-die') return 'Percentile die (d100)'
  const body = unsigned(token.text)
  const label = SPECIAL_DICE[token.rule]
  if (label !== undefined) return `${label}: ${body}`
  const options = optionsAt(body)
  return options === undefined ? body : (optionsToDescription(options)[0] ?? body)
}

/** A modifier described on the pool it follows, so a form that takes its target from the die reads right. */
function describeModifier(pool: string, token: Lexeme): string {
  // A modifier its own pool cannot take (Section 4.2, or out of the die's range) is
  // still explained, on a plain pool that can.
  const options = [pool, '1d6', '99d99']
    .map(p => optionsAt(p, token.text))
    .find(o => o !== undefined)
  if (options === undefined) return token.text
  return optionsToDescription(options).slice(1).join(', ') || token.text
}

const OPERATORS: Readonly<Record<string, (value: number) => string[]>> = {
  '+': plusText.describe,
  '-': minusText.describe,
  '*': multiplyText.describe,
  '//': integerDivideText.describe,
  '%': moduloText.describe,
  '/': value => [`Divide by ${value}, exactly`]
}

const FUNCTIONS: Readonly<Record<string, string>> = {
  floor: 'Round down',
  ceil: 'Round up',
  round: 'Round to the nearest integer',
  abs: 'Absolute value'
}

/** Foundry's `x` takes a bare target (`x10` is `x=10`); described as the RDN form it means. */
function explodeForm(token: Lexeme): Lexeme {
  const operand = /^\d/.test(token.operand) ? `=${token.operand}` : token.operand
  const text = operand === '' ? '!' : `!{${operand}}`
  return { ...token, text }
}

function describe(token: Lexeme, pool: string): string {
  if (token.kind === 'die') return describeDie(token)
  if (token.kind === 'function') return FUNCTIONS[token.literal.toLowerCase()] ?? token.text
  if (token.rule === 'alt-x') return describeModifier(pool, explodeForm(token))
  if (token.kind === 'modifier' || token.kind === 'alternative' || token.rule === 'mod-sort') {
    return describeModifier(pool, token)
  }
  const value = /\d+$/.exec(token.text)?.[0]
  const operator = OPERATORS[token.literal]
  if (value !== undefined && operator !== undefined) {
    return operator(Number(value))[0] ?? token.text
  }
  return token.text
}

/**
 * An operator written right before its number (`+5`, `*2`) is one token, as is a
 * sign written right before a die (`-1d6`), so each reads as one step.
 */
function joined(tokens: readonly Lexeme[]): readonly Lexeme[] {
  const out: Lexeme[] = []
  for (const token of tokens) {
    const previous = out.at(-1)
    const join =
      previous !== undefined &&
      previous.kind === 'operator' &&
      previous.end === token.start &&
      (token.kind === 'number' || (token.kind === 'die' && previous.rule === 'add-op'))
    if (!join) {
      out.push(token)
      continue
    }
    const text = `${previous.text}${token.text}`
    out[out.length - 1] =
      token.kind === 'die'
        ? { ...token, text, start: previous.start }
        : { ...previous, text, operand: token.operand, end: token.end }
  }
  return out
}

/** The lexer's tokens for as much of the notation as it reads, and where it stopped. */
function lexPrefix(notation: string): { tokens: readonly Lexeme[]; stop: number } {
  try {
    return { tokens: lex(notation), stop: notation.length }
  } catch (error) {
    if (!(error instanceof NotationParseError)) throw error
    const at = error.context?.position ?? 0
    if (at <= 0) return { tokens: [], stop: 0 }
    const head = lexPrefix(notation.slice(0, at))
    return { tokens: head.tokens, stop: Math.min(head.stop, at) }
  }
}

function filler(notation: string, start: number, end: number, unknown: boolean): Token {
  const text = notation.slice(start, end)
  return unknown
    ? { text, key: 'unknown', category: 'unknown', start, end, description: '' }
    : { text, key: ' ', category: 'Special', start, end, description: text }
}

/**
 * Splits notation into tokens that cover it end to end, each with its docs key,
 * category and description. Never throws.
 */
export function tokenize(notation: string): readonly Token[] {
  const { tokens, stop } = lexPrefix(notation)
  const out: Token[] = []
  const state = { at: 0, pool: '1d6' }
  for (const token of joined(tokens)) {
    if (token.start > stop) break
    if (token.start > state.at) out.push(filler(notation, state.at, token.start, false))
    if (token.kind === 'die') state.pool = unsigned(token.text)
    out.push({
      text: token.text,
      key: keyOf(token),
      category: categoryOf(token),
      start: token.start,
      end: token.end,
      description: describe(token, state.pool)
    })
    state.at = token.end
  }
  const end = stop === notation.length ? notation.length : stop
  const trailing = /\s*$/.exec(notation.slice(state.at, end))?.[0].length ?? 0
  if (end - trailing > state.at) out.push(filler(notation, state.at, end - trailing, true))
  else if (end > state.at) out.push(filler(notation, state.at, end, false))
  if (end < notation.length)
    out.push(filler(notation, Math.max(end, state.at), notation.length, true))
  return out
}
