// Which colour each modifier is drawn in, shared by a roll's steps and the
// notation input so the two colour a modifier alike. Kept apart from the
// steps so the input does not pull in the roll trace. Not a public entry.
import type { NotationDoc } from '@randsum/roller/docs'
import type { Token } from '@randsum/roller/tokenize'

/**
 * The ink a step is drawn in: its modifier's spec category. Dice stay plain;
 * only a step's label, its pip and the lane segments into the dice it changed
 * take the ink. `filter` and `subtract` are red, which means removal.
 */
export type StepInk = 'plain' | 'clamp' | 'substitute' | 'generate' | 'filter' | 'add' | 'subtract'

export const MODIFIER_INKS: Readonly<Record<string, StepInk>> = {
  cap: 'clamp',
  replace: 'substitute',
  reroll: 'substitute',
  unique: 'substitute',
  explode: 'generate',
  explodeSequence: 'generate',
  compound: 'generate',
  penetrate: 'generate',
  wildDie: 'generate',
  drop: 'filter',
  keep: 'filter',
  plus: 'add',
  minus: 'subtract'
}

/** The modifier each notation token applies, keyed by the token's docs key. */
const TOKEN_MODIFIERS: Readonly<Record<string, string>> = {
  'C{..}': 'cap',
  'V{..}': 'replace',
  'R{..}': 'reroll',
  'ro{..}': 'reroll',
  '!': 'explode',
  '!o': 'explode',
  '!N': 'explode',
  '!!': 'compound',
  '!p': 'penetrate',
  '!s{..}': 'explodeSequence',
  '!i': 'explodeSequence',
  '!r': 'explodeSequence',
  W: 'wildDie',
  U: 'unique',
  L: 'drop',
  H: 'drop',
  'D{..}': 'drop',
  K: 'keep',
  '#{..}': 'count',
  'S{..}': 'count',
  'F{..}': 'count',
  'sf{..}': 'count',
  'df{..}': 'count',
  'ms{..}': 'minus',
  'ms{<..}': 'minus',
  '*': 'multiply',
  '+': 'plus',
  '-': 'minus',
  '//': 'integerDivide',
  '%': 'modulo',
  sort: 'sort',
  '**': 'multiplyTotal'
}

export function tokenModifier(token: Token): string | undefined {
  return token.key === 'K' && token.text.startsWith('KM') ? 'drop' : TOKEN_MODIFIERS[token.key]
}

/**
 * The ink a notation token is drawn in, the one its step's row takes, so the
 * input and the roll's steps colour the same modifier alike. Undefined for a
 * token no step row shows, such as the core roll or a count.
 */
export function tokenInk(token: Token): StepInk | undefined {
  return MODIFIER_INKS[tokenModifier(token) ?? '']
}

/** A notation token's colour on a dark and a light scheme, by its spec category. */
const CATEGORY_COLOURS: Readonly<
  Record<string, { readonly dark: string; readonly light: string }>
> = {
  Core: { dark: '#f2f2f3', light: '#0f0f11' },
  Special: { dark: '#f2f2f3', light: '#0f0f11' },
  Clamp: { dark: '#47d6cf', light: '#00807b' },
  Map: { dark: '#6fc8ff', light: '#0070b0' },
  Substitute: { dark: '#6fc8ff', light: '#0070b0' },
  Generate: { dark: '#e1b75c', light: '#8d6000' },
  Accumulate: { dark: '#e1b75c', light: '#8d6000' },
  Filter: { dark: '#ff9d9e', light: '#ab4046' },
  Reinterpret: { dark: '#bdb0ff', light: '#6a57b3' },
  Scale: { dark: '#8bd28d', light: '#267d30' }
}

/** Muted: structure (repeat, parentheses, pool groups, labels), Dispatch and Order. */
const MUTED = { dark: '#a3a3aa', light: '#63636a' } as const

/** Notation that is neither a die nor a modifier, drawn muted. */
const SYNTAX_KEYS: ReadonlySet<string> = new Set(['xN', '( )', '{ , }', 'label'])

/** The colour a docs entry's tokens take, on a dark and a light scheme. */
export function docColours(doc: NotationDoc): { readonly dark: string; readonly light: string } {
  if (SYNTAX_KEYS.has(doc.key)) return MUTED
  return CATEGORY_COLOURS[doc.category] ?? MUTED
}
