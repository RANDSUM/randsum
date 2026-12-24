import type { Lexeme } from './scan'
import type { PoolKind } from './specs'
import type { FoundryForm, FoundryPool } from './foundry'
import { rewriteFoundry } from './foundry'
import { lexModifier, scan } from './scan'
import type { ExprNode } from './expression'
import { buildExpression, dieSigns, isArithmetic, simplify } from './expression'
import { MODIFIER_SPECS } from './specs'
import { disallowedInText, leadingWhitespace, loneSurrogateAt, trimWhitespace } from '../text'

/** Maximum notation length accepted by every public surface (RDN safety limit). */
const MAX_NOTATION_LENGTH = 1000

/** A single die pool with the modifier lexemes that bind to it. */
export interface PoolNode {
  readonly kind: PoolKind
  /** Arithmetic combination with the preceding pool ('' for the first pool). */
  readonly sign: '+' | '-' | ''
  /** Pool head text without the leading sign (e.g. '2d6', 'dF', '3DD6'). */
  readonly body: string
  /** The modifier lexemes bound to this pool, in source order. */
  readonly modifiers: readonly Lexeme[]
  /** Annotation label content (without the surrounding brackets), if present. */
  readonly label?: string
}

/** A trailing `xN` repeat operator. */
interface RepeatNode {
  readonly count: number
  /** Offset of the `x` in the caller's (untrimmed) string. */
  readonly position: number
}

export interface ParseError {
  readonly message: string
  readonly position: number
}

export interface ParseResult {
  readonly valid: boolean
  /**
   * The die expressions, in written order. When `expression` is absent they
   * carry their own arithmetic and the total is their signed sum; when present
   * they carry none, and the total is `expression` over their totals.
   */
  readonly pools: readonly PoolNode[]
  /** The arithmetic over `pools` that a signed sum cannot express (RDN 8.7, 8.10). */
  readonly expression?: ExprNode
  /** `expression` as written, without whitespace or the repeat run: `(1d8+4)*2`. */
  readonly expressionText?: string
  /** The trailing repeat run, left to right. */
  readonly repeats: readonly RepeatNode[]
  readonly error?: ParseError
}

/** Lexemes that end a die expression: arithmetic structure (RDN 8.7, 8.10). */
const STRUCTURE: ReadonlySet<string> = new Set(['operator', 'number', 'open', 'close', 'separator'])

/**
 * Whitespace may surround an operator, a parenthesis, a brace or a group's comma,
 * and nowhere else between tokens (RDN 8.2): `1d20 + 5` and `{1d6, 1d8}` are
 * valid, `4d6 L` is not. An arithmetic modifier (`+5`) or a signed die (`+2d6`)
 * counts as an operator.
 */
function strayWhitespace(lexemes: readonly Lexeme[]): Lexeme | undefined {
  const operatorLike = (t: Lexeme | undefined): boolean =>
    t !== undefined &&
    (STRUCTURE.has(t.role) ||
      isArithmetic(t) ||
      (t.role === 'pool' && (t.sign === '+' || t.sign === '-')))
  return lexemes.find((t, i) => {
    if (t.role !== 'space') return false
    const before = lexemes[i - 1]
    const after = lexemes[i + 1]
    // After a `)` or `}` only an operator, closer or comma may follow a space:
    // a modifier is written against what it modifies (`{1d6,1d8} kh` is an error).
    const beforeOk = before !== undefined && ['operator', 'open', 'separator'].includes(before.role)
    const afterOk = operatorLike(after) && after?.role !== 'number'
    return !(beforeOk || afterOk)
  })
}

const COUNT_FAMILY_KEYS = new Set(['#{..}', 'S{..}', 'F{..}', 'sf{..}', 'df{..}'])

// The options key each lexeme fills. Keep Middle (`Km`) writes a Drop; other
// Keeps fill their own `keep`.
const OPTION_KEY_BY_LEXEME_KEY = new Map(MODIFIER_SPECS.map(spec => [spec.key, spec.schema.name]))
const KEEP_MIDDLE = /^k(?:h)?m/i
const CONDITIONAL_DROP = /^d\{/i
// Adding and subtracting commute, so one may sit between the other's repeats.
const COMMUTES: Readonly<Record<string, string>> = { minus: 'plus' }
// Total modifiers (and Sort) run once the pool is final, so only a modifier of the
// same side can come between two repeats and change what they do.
const AFTER_POOL = new Set(['Scale', 'Reinterpret', 'Order'])

/**
 * The first modifier written after arithmetic in one pool's lexemes, which RDN 6.9
 * forbids, as Foundry VTT does: its modifiers end at the first operator. `4d6L+2`
 * is valid, `4d6+2L` and `5d10+2S{7}` are not.
 */
function afterArithmetic(lexemes: readonly Lexeme[]): Lexeme | undefined {
  // Margin of Success is a Scale modifier, but Foundry reads it as one of the
  // term's modifiers (`4d6ms10kh3`), so it may come anywhere among them, and
  // like them not after arithmetic.
  const arithmetic = isArithmetic
  const arithmeticAt = lexemes.findIndex(arithmetic)
  if (arithmeticAt < 0) return undefined
  return lexemes.slice(arithmeticAt + 1).find(t => t.role === 'modifier' && !arithmetic(t))
}

/**
 * A repeat of a merging modifier (`+1`, `L`) that a different modifier on its own
 * side was written between, as in `2d6+1*2+3` or `4d6L!L`. Repeats merge and run
 * once, at the first, so read left to right that notation would not roll as written.
 */
function splitRepeat(bound: readonly Lexeme[]): Lexeme | undefined {
  // A lexeme belongs to its schema, whose lexemes are parsed together, and to the
  // options key it fills; `Km` is a Keep that fills `drop`. Both must stay together.
  const groupsOf = (t: Lexeme): readonly string[] => {
    const schema = OPTION_KEY_BY_LEXEME_KEY.get(t.key) ?? t.key
    const optionKey = t.key === 'K' && KEEP_MIDDLE.test(t.text) ? 'drop' : schema
    return schema === optionKey ? [schema] : [schema, optionKey]
  }
  const family = (group: string): string => COMMUTES[group] ?? group
  // Per group seen so far: its side, and whether another modifier of that side
  // has come since. One pass, and at most a few entries per modifier kind.
  const seen = new Map<string, { afterPool: boolean; split: boolean }>()
  for (const t of bound) {
    // Sort only orders the dice for display, so it splits nothing.
    if (t.role !== 'modifier' || t.category === 'Order') continue
    const afterPool = AFTER_POOL.has(t.category)
    const groups = groupsOf(t)
    if (groups.some(group => seen.get(group)?.split)) return t
    const families = new Set(groups.map(family))
    for (const [group, entry] of seen) {
      if (entry.afterPool === afterPool && !families.has(family(group))) entry.split = true
    }
    for (const group of groups) {
      if (!seen.has(group)) seen.set(group, { afterPool, split: false })
    }
  }
  return undefined
}

/** Modifier lexemes whose repeats sum (`+2+3`, `LL`), so a pool may hold several. */
const SUMMING = /^(?:[+-]\d+|ms\{\d+\}|[LH]\d*)$/i

/** Flags that say the same thing twice (`4d6UU`), so a repeat loses nothing. */
const FLAG = /^(?:!|!!|!p|!i|!r|W|U|sa|sd)$/i

/**
 * What a modifier lexeme sets, for the once-per-pool rule. `K`, `kl` and `Km` share
 * a lexeme key but set different things; `!s{..}`, `!i` and `!r` all set the
 * explode sequence; `L`, `H` and `D{..}` share `drop`.
 */
function modifierKind(lexeme: Lexeme): string {
  if (lexeme.key === 'K') return lexeme.text.replace(/\d+$/, '').toLowerCase().replace(/^kh$/, 'k')
  if (lexeme.key === 'drop') return lexeme.text.slice(0, 1).toUpperCase()
  return lexeme.key
}

const LEADING_QUANTITY = /^\d+/
const STANDARD_BODY = /^\d*[Dd]([1-9]\d*)$/

const SPECIAL_BODY = /^\d*(?:[Gg]|[Dd][Dd]|[Zz])([1-9]\d*)$/

/**
 * True when a pool head satisfies the positive-integer contract. A leading digit
 * run is the quantity and must not start with 0 (rejects `0d6`, `09g6`). The
 * sides of a standard, geometric, draw or zero-bias die are a positive integer
 * too (rejects `1d0`, `g0`, `z06`, `DD0`).
 */
function poolMagnitudeValid(kind: PoolKind, body: string): boolean {
  const quantity = LEADING_QUANTITY.exec(body)?.[0]
  if (quantity !== undefined && !/^[1-9]/.test(quantity)) return false
  if (kind === 'standard') return STANDARD_BODY.test(body)
  if (kind === 'geometric' || kind === 'draw' || kind === 'zeroBias') return SPECIAL_BODY.test(body)
  return true
}

/** The die a Foundry default reads: a numbered die's sides, else none. */
function foundryPool(head: Lexeme | undefined): FoundryPool {
  const kind = head?.poolKind ?? 'standard'
  const body = head?.text.replace(/^[+-]/, '') ?? ''
  const sides =
    kind === 'percentile'
      ? 100
      : kind === 'standard' || kind === 'draw'
        ? Number(/(\d+)$/.exec(body)?.[1] ?? Number.NaN)
        : Number.NaN
  return { kind, sides: Number.isNaN(sides) ? undefined : sides }
}

/**
 * Rewrite each Foundry lexeme into the RDN modifier it means on its pool. The
 * lexeme keeps its place, so an error later on still points at what was typed.
 * A `df` folds into its pool's `cs` and leaves no lexeme of its own.
 */
function resolveFoundry(
  lexemes: readonly Lexeme[]
): { readonly lexemes: readonly Lexeme[] } | ParseError {
  // A repeat has to end the notation, so `xN` with a pool or modifier after it
  // can only be Foundry's explode on N (`5d10x10cs>=8`). One followed by a label
  // alone stays a misplaced repeat (`4d6Lx6[stats]`), rejected below.
  const lastNonRepeat = lexemes.findLastIndex(t => t.role === 'pool' || t.role === 'modifier')
  const marked = lexemes.map(
    (t, i): Lexeme =>
      t.role === 'repeat' && i < lastNonRepeat
        ? {
            ...t,
            role: 'modifier',
            key: '!',
            category: 'Generate',
            foundry: { code: 'x', value: Number(t.text.slice(1)) }
          }
        : t
  )
  if (!marked.some(t => t.foundry !== undefined)) return { lexemes }

  // One pass: split into pools, so each Foundry form sees its own pool's die and
  // the other Foundry forms beside it.
  const groups = marked.reduce<Lexeme[][]>((acc, t) => {
    if (t.role === 'pool' || STRUCTURE.has(t.role) || acc.length === 0) acc.push([t])
    else acc[acc.length - 1]?.push(t)
    return acc
  }, [])
  const out: Lexeme[] = []
  for (const group of groups) {
    const pool = foundryPool(group[0]?.role === 'pool' ? group[0] : undefined)
    const byCode = new Map<string, FoundryForm[]>()
    for (const t of group) {
      if (t.foundry === undefined) continue
      const same = byCode.get(t.foundry.code)
      if (same === undefined) byCode.set(t.foundry.code, [t.foundry])
      else same.push(t.foundry)
    }
    // `min` and `max` make one Cap, which runs where the first is written, so no
    // other dice modifier may come between them (`4d6max3!min2`).
    const bounds = group.flatMap((t, i) =>
      t.foundry?.code === 'min' || t.foundry?.code === 'max' ? [i] : []
    )
    const [firstBound, secondBound] = bounds
    if (firstBound !== undefined && secondBound !== undefined) {
      const between = group
        .slice(firstBound + 1, secondBound)
        .find(t => t.role === 'modifier' && !AFTER_POOL.has(t.category))
      if (between) {
        return {
          message: `Foundry's min and max make one cap, so "${between.text}" cannot come between them`,
          position: between.start
        }
      }
    }
    for (const [index, lexeme] of group.entries()) {
      const form = lexeme.foundry
      if (form === undefined) {
        out.push(lexeme)
        continue
      }
      // The Cap is written once; a third bound is rejected by rewriteFoundry.
      if (index === secondBound && bounds.length === 2) continue
      const rewrite = rewriteFoundry(form, pool, code => byCode.get(code)?.find(f => f !== form))
      if (!rewrite.ok) return { message: rewrite.message, position: lexeme.start }
      if (rewrite.text === '') continue
      const rdn = lexModifier(rewrite.text)
      if (rdn === null) return { message: `Unexpected "${lexeme.text}"`, position: lexeme.start }
      out.push({ ...lexeme, text: rewrite.text, key: rdn.key, category: rdn.category })
    }
  }
  return { lexemes: out }
}

/**
 * Each die expression's lexemes: a pool and what follows it up to the next pool
 * or arithmetic structure. Its arithmetic modifiers (`+2`) stay in, for the
 * arithmetic-last rule.
 */
function dieRanges(lexemes: readonly Lexeme[]): readonly (readonly Lexeme[])[] {
  return lexemes.flatMap((t, i) => {
    if (t.role !== 'pool') return []
    const rest = lexemes.slice(i + 1)
    const stop = rest.findIndex(u => u.role === 'pool' || STRUCTURE.has(u.role))
    return [lexemes.slice(i, stop === -1 ? lexemes.length : i + 1 + stop)]
  })
}

function invalid(message: string, position: number): ParseResult {
  return { valid: false, pools: [], repeats: [], error: { message, position } }
}

function buildPool(head: Lexeme, bound: readonly Lexeme[]): PoolNode {
  const label = bound.find(t => t.role === 'annotation')?.text.slice(1, -1)
  return {
    kind: head.poolKind ?? 'standard',
    sign: head.sign ?? '',
    body: head.text.replace(/^[+-]/, ''),
    modifiers: bound.filter(t => t.role === 'modifier'),
    ...(label !== undefined ? { label } : {})
  }
}

/**
 * Structural parse of a notation string. Layers grammar rules over the lexer:
 * the string must begin with a pool, every lexeme must be known, magnitudes must
 * be positive integers, and a pool takes at most one Count-family modifier. The
 * returned AST (pools + bound modifiers) drives notationToOptions and roll.
 *
 * This is the single acceptance authority — `isDiceNotation` is `parse().valid`.
 */
export function parseNotation(input: string): ParseResult {
  // The lexer positions lexemes relative to the trimmed string; track the leading
  // whitespace so every reported error offset is in the caller's coordinates.
  // Ill-formed input is rejected, never repaired (RDN 8): a lone surrogate is not
  // a Unicode scalar value.
  const surrogate = loneSurrogateAt(input)
  if (surrogate >= 0) {
    return invalid('A lone surrogate is not Unicode text', surrogate)
  }
  // Only space, tab, CR and LF are whitespace (RDN 8.2); trim() would also strip
  // U+FEFF and U+00A0, which are errors.
  const trimOffset = leadingWhitespace(input)
  const trimmed = trimWhitespace(input)
  if (trimmed.length === 0) return invalid('Empty notation', 0)
  if (trimmed.length > MAX_NOTATION_LENGTH) {
    return invalid(
      `Notation exceeds ${MAX_NOTATION_LENGTH} characters`,
      MAX_NOTATION_LENGTH + trimOffset
    )
  }

  const scanned = scan(trimmed)

  // Every lexeme must be known.
  const unknown = scanned.find(t => t.role === 'unknown')
  if (unknown) return invalid(`Unexpected "${unknown.text}"`, unknown.start + trimOffset)

  // Annotation and face text hold no control character, line break or
  // noncharacter (RDN 8). The syntax around them is ASCII, so the whole lexeme
  // is checked.
  const badText = scanned.find(
    t => (t.role === 'annotation' || t.poolKind === 'custom') && disallowedInText(t.text) >= 0
  )
  if (badText) {
    const at = disallowedInText(badText.text)
    return invalid(
      `${badText.role === 'annotation' ? 'Annotation' : 'Face'} text cannot hold U+${(badText.text.codePointAt(at) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`,
      badText.start + at + trimOffset
    )
  }

  const space = strayWhitespace(scanned)
  if (space) {
    return invalid(
      'Whitespace may surround an operator, a parenthesis or a brace, not come between a die and its modifiers',
      space.start + trimOffset
    )
  }
  const significant = scanned.filter(t => t.role !== 'space')

  // Arithmetic comes last in each die expression. Checked before the Foundry
  // rewrite too, which folds a `df` into its pool's count and leaves no lexeme
  // where it was.
  const late = dieRanges(significant)
    .map(range => afterArithmetic(range))
    .find(t => t !== undefined)
  if (late) {
    return invalid(
      `"${late.text}" comes after arithmetic, which must come last; write it before`,
      late.start + trimOffset
    )
  }

  // Foundry VTT spellings become the RDN modifiers they mean (Section 8.9), so
  // every rule below sees RDN alone.
  const resolved = resolveFoundry(significant)
  if ('message' in resolved) return invalid(resolved.message, resolved.position + trimOffset)
  const lexemes = resolved.lexemes

  if (lexemes.length === 0) return invalid('No die expression found', 0)

  // A repeat operator (xN) repeats everything to its left, so it may only appear
  // in a trailing run. resolveFoundry has read any `xN` with a pool or modifier
  // after it as Foundry's explode on N; one with only a label after it is here.
  const strayRepeat = lexemes.find(
    (t, i) =>
      t.role === 'repeat' && lexemes[i + 1] !== undefined && lexemes[i + 1]?.role !== 'repeat'
  )
  if (strayRepeat) {
    return invalid(
      `Repeat "${strayRepeat.text}" must be at the end of the notation`,
      strayRepeat.start + trimOffset
    )
  }

  // An operand is an exact integer: past 2^53 - 1 a number silently rounds, and
  // a long enough digit run becomes Infinity.
  const tooBig = lexemes.find(
    t =>
      (t.role === 'modifier' || t.role === 'number') &&
      (t.text.match(/\d+/g) ?? []).some(digits => !Number.isSafeInteger(Number(digits)))
  )
  if (tooBig) {
    return invalid(`"${tooBig.text}" holds a number too large to use`, tooBig.start + trimOffset)
  }

  // Every pool head must satisfy the positive-integer contract.
  const badPool = lexemes.find(
    t =>
      t.role === 'pool' &&
      !poolMagnitudeValid(t.poolKind ?? 'standard', t.text.replace(/^[+-]/, ''))
  )
  if (badPool) return invalid(`Invalid die "${badPool.text}"`, badPool.start + trimOffset)

  // Unbraced `!` / `!!` / `!p` / `!o` / `!N`, `!s` and W fire on the maximum face, which dF, zN
  // and d{...} dice do not define. A braced `!{>0}` names its own trigger.
  const maxFace = lexemes.find(
    (t, i) =>
      (t.key === '!s' ||
        t.key === 'W' ||
        (/^!(?:!?p?|o|N)$/.test(t.key) && !t.text.includes('{'))) &&
      ['fate', 'zeroBias', 'custom', 'coin'].includes(
        lexemes
          .slice(0, i)
          .reverse()
          .find(u => u.role === 'pool')?.poolKind ?? ''
      )
  )
  if (maxFace) {
    return invalid(
      `"${maxFace.text}" needs a condition on dF, zN, dc and d{...}`,
      maxFace.start + trimOffset
    )
  }

  // A custom-faces die lists at least one face per comma: `d{a,}` has an empty one.
  const emptyFace = lexemes.find(
    t =>
      t.role === 'pool' &&
      t.poolKind === 'custom' &&
      (/\{([^}]*)\}/.exec(t.text)?.[1] ?? '').split(',').some(face => trimWhitespace(face) === '')
  )
  if (emptyFace) {
    return invalid(`"${emptyFace.text}" has an empty face`, emptyFace.start + trimOffset)
  }

  // `!!N{..}` and `!pN{..}` would keep the condition and drop the depth.
  const depthAndCondition = lexemes.find(t => /^!(?:!|p)\d+\{/i.test(t.text))
  if (depthAndCondition) {
    return invalid(
      `"${depthAndCondition.text}" takes a depth or a condition, not both`,
      depthAndCondition.start + trimOffset
    )
  }

  // Explode Sequence rolls each listed size, so every size must be a real die.
  const zeroSize = lexemes.find(t => t.key === '!s' && /[{,]0+[,}]/.test(t.text))
  if (zeroSize) {
    return invalid(`"${zeroSize.text}" lists a die with no sides`, zeroSize.start + trimOffset)
  }

  // The arithmetic over the die expressions (RDN 8.7, 8.10). The trailing `xN`
  // run (the only position `xN` is accepted) is returned separately;
  // notationToOptions applies it to the whole expression.
  const built = buildExpression(
    lexemes.filter(t => t.role !== 'repeat'),
    trimmed.length
  )
  if ('message' in built) return invalid(built.message, built.position + trimOffset)
  const groups = built.dice

  // Within one pool a modifier that sets a value may appear once (RDN §8.3):
  // a second `*3`, `V{..}` or `sd` would otherwise be dropped without a word.
  // Only the summing forms (+N, -N, ms{N}, L, H) may repeat, and a flag may be
  // written twice.
  for (const { bound } of groups) {
    // At most one Count-family modifier in a pool (RDN P5).
    const countFamily = bound.filter(t => t.role === 'modifier' && COUNT_FAMILY_KEYS.has(t.key))
    if (countFamily.length > 1) {
      return invalid(
        'Only one Count-family modifier (#{}, S{}, F{}) is permitted',
        (countFamily[1]?.start ?? 0) + trimOffset
      )
    }
    // A count replaces the total, so a Margin of Success written before it, the one
    // Scale modifier that may come early, would be lost: `4d6ms{5}#{>3}` is an error.
    const countAt = bound.findIndex(t => COUNT_FAMILY_KEYS.has(t.key))
    const lostMargin = bound.slice(0, Math.max(countAt, 0)).find(t => t.category === 'Scale')
    if (lostMargin) {
      return invalid(
        `"${lostMargin.text}" comes before a count, which would replace it; write it after`,
        lostMargin.start + trimOffset
      )
    }
    // Drop applies its conditions before its positions (RDN 6.5.4), so a drop by
    // condition written after a drop by position would not run as written.
    const byPosition = bound.findIndex(
      t =>
        (t.key === 'drop' && !CONDITIONAL_DROP.test(t.text)) ||
        (t.key === 'K' && KEEP_MIDDLE.test(t.text))
    )
    const lateCondition = bound.find(
      (t, i) =>
        byPosition >= 0 && i > byPosition && t.key === 'drop' && CONDITIONAL_DROP.test(t.text)
    )
    if (lateCondition) {
      return invalid(
        `"${lateCondition.text}" drops by condition after a drop by position; write it first`,
        lateCondition.start + trimOffset
      )
    }
    // The wild die is the pool's last die; a Drop or Keep before it could remove it.
    const firstFilter = bound.findIndex(t => t.role === 'modifier' && t.category === 'Filter')
    const lateWild = bound.find((t, i) => firstFilter >= 0 && i > firstFilter && t.key === 'W')
    if (lateWild) {
      return invalid(
        `"${lateWild.text}" comes after a drop or keep, which could remove the wild die; write it first`,
        lateWild.start + trimOffset
      )
    }
    const split = splitRepeat(bound)
    if (split) {
      return invalid(
        `"${split.text}" repeats a modifier with another one between them; write its repeats together`,
        split.start + trimOffset
      )
    }
    // Keep highest and Keep lowest name two different pools to keep.
    const keeps = bound.filter(t => t.key === 'K' && /^k(?:l|h|\d|$)/i.test(t.text))
    const second = keeps.find(t => modifierKind(t) !== modifierKind(keeps[0] ?? t))
    if (second) {
      return invalid(
        `"${second.text}" cannot join "${keeps[0]?.text}": keep the highest or the lowest, not both`,
        second.start + trimOffset
      )
    }
    const annotations = bound.filter(t => t.role === 'annotation')
    if (annotations.length > 1) {
      return invalid(
        'A die expression takes one annotation',
        (annotations[1]?.start ?? 0) + trimOffset
      )
    }
    const repeated = bound.find(
      (t, i) =>
        t.role === 'modifier' &&
        !SUMMING.test(t.text) &&
        bound
          .slice(0, i)
          .some(
            u =>
              u.role === 'modifier' &&
              modifierKind(u) === modifierKind(t) &&
              !(FLAG.test(t.text) && u.text.toLowerCase() === t.text.toLowerCase())
          )
    )
    if (repeated) {
      return invalid(
        `"${repeated.text}" repeats a modifier this die expression already has`,
        repeated.start + trimOffset
      )
    }
  }

  const repeats = lexemes
    .filter(t => t.role === 'repeat')
    .map(t => ({ count: Number(t.text.slice(1)), position: t.start + trimOffset }))

  // A sum of die expressions folds back into die expressions that carry their
  // own arithmetic; anything else keeps the tree.
  const folded = simplify(built.tree, groups.length)
  if (folded === undefined) {
    // The tree computes the total; a pool's sign only tells its records (and
    // `diceMaximum`) whether it adds or subtracts.
    const signs = dieSigns(built.tree)
    const pools = groups.map(({ head: poolHead, bound }, index) =>
      buildPool({ ...poolHead, sign: signs.get(index) === '-' ? '-' : '' }, bound)
    )
    const expressionText = significant
      .filter(t => t.role !== 'repeat')
      .map(t => t.text)
      .join('')
    return { valid: true, pools, repeats, expression: built.tree, expressionText }
  }
  const pools = folded.map(({ index, sign, arithmetic }) => {
    const { head: poolHead, bound } = groups[index] ?? { head: lexemes[0], bound: [] }
    const synthesized = arithmetic.flatMap((text): Lexeme[] => {
      const rdn = lexModifier(text)
      return rdn === null
        ? []
        : [
            {
              text,
              key: rdn.key,
              category: rdn.category,
              start: poolHead?.end ?? 0,
              end: poolHead?.end ?? 0,
              role: 'modifier'
            }
          ]
    })
    return buildPool({ ...(poolHead as Lexeme), sign }, [...bound, ...synthesized])
  })
  return { valid: true, pools, repeats }
}
