// Foundry VTT spellings (RDN Section 8.9).
//
// Foundry writes most modifiers RANDSUM also has, but spells them its own way:
// letters for symbols (`x` for `!`, `d` for `L`), bare conditions with no braces
// (`r<3`, `cs>=8`) and defaults taken from the die (`r` rerolls the lowest face).
// The lexer recognizes each form where no RDN modifier matches, keeps its text
// for display, and `resolveFoundry` rewrites it into the RDN modifier it means
// once its pool is known. Everything past the lexer sees only RDN.
//

import type { ModifierCategory } from './specs'

export type FoundryCode =
  | 'd'
  | 'dl'
  | 'dh'
  | 'r'
  | 'rr'
  | 'x'
  | 'min'
  | 'max'
  | 'cs'
  | 'cf'
  | 'df'
  | 'even'
  | 'odd'
  | 'ms'
  | 'xo'
  | 'xN'
  | 'sf'
  | 'c'

/** A Foundry modifier as written: its code and its optional condition or count. */
export interface FoundryForm {
  readonly code: FoundryCode
  readonly op?: string
  readonly value?: number
  /** `xN=M`'s N: how many new dice at most. */
  readonly limit?: number
}

interface FoundrySpec {
  readonly code: FoundryCode
  readonly category: ModifierCategory
  /** The NOTATION_DOCS key of the RDN modifier this form means. */
  readonly docKey: string
  /** Sticky, case-insensitive; group 1 is the operator, group 2 the number. */
  readonly matcher: RegExp
}

const CMP = '(>=|<=|>|<|=)?(\\d+)'

function spec(
  code: FoundryCode,
  category: ModifierCategory,
  docKey: string,
  source: string
): FoundrySpec {
  return { code, category, docKey, matcher: new RegExp(source, 'iy') }
}

// Tried in order at a cursor, after every RDN modifier and before the repeat
// operator, so a longer code always wins over its prefix (`dh` over `d`, `rr`
// over `r`, `x2=10` over the `x2` repeat).
const FOUNDRY_SPECS: readonly FoundrySpec[] = [
  spec('df', 'Reinterpret', '#{..}', `df(?:${CMP})?`),
  spec('dh', 'Filter', 'H', '()dh(\\d+)?'),
  spec('dl', 'Filter', 'L', '()dl(\\d+)?'),
  spec('d', 'Filter', 'L', '()d(\\d+)?(?!\\{)'),
  spec('rr', 'Substitute', 'R{..}', `rr(?:${CMP})?`),
  spec('r', 'Substitute', 'ro{..}', `r(?:${CMP})?`),
  spec('xo', 'Generate', '!o', `xo(?:${CMP})?`),
  // `x5=10`: the limit, then the condition (read from the text below).
  spec('xN', 'Generate', '!N', 'x\\d+(>=|<=|>|<|=)(\\d+)'),
  // A bare `x` straight before a digit is the RDN repeat (`4d6x6`), never this.
  spec('x', 'Generate', '!', 'x(?:(>=|<=|>|<|=)(\\d+)|(?!\\d))'),
  spec('min', 'Clamp', 'C{..}', '()min(\\d+)'),
  spec('max', 'Clamp', 'C{..}', '()max(\\d+)'),
  spec('cs', 'Reinterpret', '#{..}', `cs(?:${CMP})?`),
  spec('cf', 'Reinterpret', '#{..}', `cf(?:${CMP})?`),
  spec('sf', 'Reinterpret', 'sf{..}', `sf(?:${CMP})?`),
  // A coin's call: `c1` counts heads, `c0` tails. After `cs` and `cf`.
  spec('c', 'Reinterpret', '#{..}', '()c(\\d+)?'),
  spec('ms', 'Scale', 'ms{..}', `ms${CMP}`),
  spec('even', 'Reinterpret', '#{..}', '()even()'),
  spec('odd', 'Reinterpret', '#{..}', '()odd()')
]

export interface FoundryMatch {
  readonly text: string
  readonly form: FoundryForm
  readonly category: ModifierCategory
  readonly docKey: string
  readonly end: number
}

/** Read a Foundry modifier at `pos`, or null. */
export function scanFoundryAt(input: string, pos: number): FoundryMatch | null {
  for (const { code, category, docKey, matcher } of FOUNDRY_SPECS) {
    matcher.lastIndex = pos
    const m = matcher.exec(input)
    if (m?.index !== pos) continue
    const op = m[1] || undefined
    const value = m[2] === undefined || m[2] === '' ? undefined : Number(m[2])
    const limit = code === 'xN' ? /^x(\d+)/i.exec(m[0])?.[1] : undefined
    return {
      text: m[0],
      form: {
        code,
        ...(op !== undefined ? { op } : {}),
        ...(value !== undefined ? { value } : {}),
        ...(limit !== undefined ? { limit: Number(limit) } : {})
      },
      category,
      docKey,
      end: matcher.lastIndex
    }
  }
  return null
}

/** What a pool tells the rewrite: its die kind and, for a numbered die, its sides. */
export interface FoundryPool {
  readonly kind: string
  /** Sides of a die whose faces run 1 to N (standard, percentile, draw); else undefined. */
  readonly sides: number | undefined
}

export type FoundryRewrite =
  { readonly ok: true; readonly text: string } | { readonly ok: false; readonly message: string }

function condition(form: FoundryForm): string {
  return `${form.op ?? ''}${form.value ?? ''}`
}

/** The most sides `even` and `odd` list faces for: one entry per face. */
const MAX_PARITY_SIDES = 100

function faces(sides: number, parity: 0 | 1): number[] {
  return Array.from({ length: sides }, (_, i) => i + 1).filter(face => face % 2 === parity)
}

/** The lowest Count Successes threshold `cs` names, when it is one (`>=N`, `>N`, `=max`). */
function successThreshold(form: FoundryForm, sides: number | undefined): number | undefined {
  const value = form.value ?? sides
  if (value === undefined) return undefined
  if (form.op === '>=') return value
  if (form.op === '>') return value + 1
  if ((form.op === undefined || form.op === '=') && value === sides) return value
  return undefined
}

/** The highest failure `df` names, when it is one (`<=N`, `<N`, `=1`). */
function failureThreshold(form: FoundryForm, sides: number | undefined): number | undefined {
  if (form.value === undefined && sides === undefined) return undefined
  const value = form.value ?? 1
  if (form.op === '<=') return value
  if (form.op === '<') return value - 1
  if ((form.op === undefined || form.op === '=') && value === 1) return value
  return undefined
}

/**
 * The RDN text for one Foundry modifier on a pool. `sibling(code)` gives another
 * Foundry form of that code on the pool, which `cs` and `df` need (together they
 * are one RDN Count Successes with failures deducted, `S{N,B}`), and `min` with
 * `max`. A lookup, not a list, so a long run of forms stays linear.
 */
export function rewriteFoundry(
  form: FoundryForm,
  pool: FoundryPool,
  sibling: (code: string) => FoundryForm | undefined
): FoundryRewrite {
  const fail = (message: string): FoundryRewrite => ({ ok: false, message })
  const ok = (text: string): FoundryRewrite => ({ ok: true, text })
  // The forms folded into another (`min` with `max`, `df` into `cs`) would hide
  // a second copy from the once-per-pool rule, so it is checked here.
  if (['min', 'max', 'df'].includes(form.code) && sibling(form.code) !== undefined) {
    return fail(`Foundry's "${form.code}" appears twice in this die expression`)
  }
  const deduct = form.code === 'cs' ? sibling('df') : undefined
  // A target taken from the die: its lowest face, on a numbered die.
  const lowest = (): string | undefined =>
    form.value !== undefined ? condition(form) : pool.sides === undefined ? undefined : '=1'

  switch (form.code) {
    case 'd':
    case 'dl':
      return ok(`L${form.value ?? 1}`)
    case 'dh':
      return ok(`H${form.value ?? 1}`)
    case 'r':
    case 'rr': {
      // With no target Foundry rerolls the lowest face, which is 1 on a numbered die.
      if (form.value === undefined && pool.sides === undefined) {
        return fail(`Foundry's "${form.code}" needs a target on this die`)
      }
      const target = form.value === undefined ? '1' : condition(form)
      return ok(form.code === 'r' ? `ro{${target}}` : `R{${target}}`)
    }
    case 'x': {
      // `x10` explodes on a 10: a bare number is an exact face, which the die must
      // have, or a misplaced repeat (`1d6x10+1`) would roll as a dead explosion.
      const exact = form.value !== undefined && (form.op === undefined || form.op === '=')
      if (exact && pool.sides !== undefined && (form.value ?? 0) > pool.sides) {
        return fail(
          `Foundry's "x${form.value}" explodes on a ${form.value}, which this die cannot roll`
        )
      }
      return ok(form.value === undefined ? '!' : `!{${form.op ?? '='}${form.value}}`)
    }
    case 'xo':
      if (form.value === undefined && pool.sides === undefined) {
        return fail(`Foundry's "xo" needs a target on this die`)
      }
      return ok(form.value === undefined ? '!o' : `!o{${form.op ?? '='}${form.value}}`)
    case 'xN':
      return ok(`!${form.limit ?? 1}{${form.op ?? '='}${form.value ?? 0}}`)
    case 'sf': {
      const target = lowest()
      return target === undefined
        ? fail(`Foundry's "sf" needs a target on this die`)
        : ok(`sf{${target}}`)
    }
    case 'c':
      if (pool.kind !== 'coin') return fail('A call ("c") is only for coins ("dc")')
      return ok(`#{=${form.value ?? 1}}`)
    case 'min':
    case 'max': {
      // A pool with both is one Cap; the parser writes it where the first of them is.
      const low = form.code === 'min' ? form : sibling('min')
      const high = form.code === 'max' ? form : sibling('max')
      const bounds = [
        ...(low ? [`<${low.value ?? 0}`] : []),
        ...(high ? [`>${high.value ?? 0}`] : [])
      ]
      return ok(`C{${bounds.join(',')}}`)
    }
    case 'ms':
      // Below a target, the margin counts down from it: the target minus the total.
      return ok(
        form.op === '<' || form.op === '<=' ? `ms{<${form.value ?? 0}}` : `ms{${form.value ?? 0}}`
      )
    case 'cs': {
      if (deduct !== undefined) {
        const success = successThreshold(form, pool.sides)
        const failure = failureThreshold(deduct, pool.sides)
        if (success === undefined || failure === undefined) {
          return fail('Foundry\'s "cs" with "df" works in RANDSUM only as "cs>=N" with "df<=N"')
        }
        return ok(`S{${success},${failure}}`)
      }
      if (form.value === undefined && pool.sides === undefined) {
        return fail('Foundry\'s "cs" needs a target on this die')
      }
      return ok(`#{${form.value === undefined ? `=${pool.sides}` : condition(form)}}`)
    }
    case 'cf':
      if (form.value === undefined && pool.sides === undefined) {
        return fail('Foundry\'s "cf" needs a target on this die')
      }
      return ok(`#{${form.value === undefined ? '=1' : condition(form)}}`)
    case 'df': {
      // Beside a `cs` it is folded into the count above; alone, each failure
      // counts as -1 in place of its value.
      if (sibling('cs') !== undefined) return ok('')
      const target = lowest()
      return target === undefined
        ? fail(`Foundry's "df" needs a target on this die`)
        : ok(`df{${target}}`)
    }
    case 'even':
    case 'odd':
      if (pool.sides === undefined || pool.sides > MAX_PARITY_SIDES) {
        return fail(
          `Foundry's "${form.code}" needs a numbered die of at most ${MAX_PARITY_SIDES} sides`
        )
      }
      return ok(`#{${faces(pool.sides, form.code === 'even' ? 0 : 1).join(',') || '0'}}`)
    default:
      return fail(`Foundry's "${form.code}" is not supported`)
  }
}
