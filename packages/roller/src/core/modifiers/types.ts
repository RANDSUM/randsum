// The shape every modifier module has. A module implements one or more lexicon
// features (`features`, as @randsum/notation-spec's lexicon names them) and the
// AST modifiers the parser makes of them (`types`): how it runs, what it records
// in the roll's trace, and its options-object form (`option`, a key of
// ModifierOptions), which the descriptions and notation are written from.
import type { ComparisonOptions, ModifierOptions } from '../../notation/types'
import type { ExplosionChain } from '../../types/modifiers'
import type { Condition, DieCore, Modifier, ModifierKind, ModifierType } from '../ast'
import type { DieDraw, Face, Roller } from '../roller'

/** The modifiers whose type is one of `T` (a variant can carry several types). */
export type ModifierOf<T extends ModifierType> = Modifier extends infer M
  ? M extends { readonly type: infer K }
    ? [Extract<K, T>] extends [never]
      ? never
      : M & { readonly type: Extract<K, T> }
    : never
  : never

/** What a pool-phase modifier is given besides the pool. */
export interface PoolContext {
  readonly core: DieCore
  readonly draw: DieDraw
  /** The die's highest face, which unconditioned explosions trigger on. */
  readonly max: number
  readonly roller: Roller
}

/** What a modifier reports beyond the pool it leaves: the trace's detail. */
export interface PoolStep {
  readonly replacements?: readonly { readonly from: number; readonly to: number }[]
  readonly explosions?: readonly ExplosionChain[]
}

export type OptionKey = keyof ModifierOptions

export interface ModifierModule<T extends ModifierType = ModifierType> {
  /** The lexicon features this module implements. */
  readonly features: readonly string[]
  readonly types: readonly T[]
  /** The options-object key it reads and writes. */
  readonly option: (m: ModifierOf<T>) => OptionKey
  /** Runs it in the pool phase (Sections 6.4, 6.5), changing `pool` in place. */
  readonly pool?: (m: ModifierOf<T>, pool: Face[], ctx: PoolContext) => PoolStep | undefined
  /** Runs it in the total phase (Section 6.6): the new total. */
  readonly total?: (m: ModifierOf<T>, pool: Face[], total: number) => number
  /** The options keys it reads (`fromOptions`). */
  readonly options: readonly OptionKey[]
  /** An options key's value as the modifiers it runs, in order. */
  readonly fromOptions: (key: OptionKey, value: unknown) => ModifierKind[]
  /** Its options-object form, merged into what the key holds already. */
  readonly toOptions: (
    m: ModifierOf<T>,
    current: unknown,
    core: DieCore
  ) => ModifierOptions[OptionKey]
}

/** A condition list as ComparisonOptions, the options-object form (Section 5). */
export function comparison(
  conditions: readonly Condition[],
  into: ComparisonOptions = {}
): ComparisonOptions {
  const out: ComparisonOptions = { ...into }
  for (const c of conditions) {
    switch (c.op) {
      case '>':
        out.greaterThan = c.value
        break
      case '>=':
        out.greaterThanOrEqual = c.value
        break
      case '<':
        out.lessThan = c.value
        break
      case '<=':
        out.lessThanOrEqual = c.value
        break
      default:
        out.exact = [...(out.exact ?? []), c.value]
    }
  }
  return out
}

/** ComparisonOptions as a condition list (Section 5): any one of them matches. */
export function conditionsOf(options: ComparisonOptions): Condition[] {
  return [
    ...(options.exact ?? []).map(value => ({ op: '=' as const, value })),
    ...(options.greaterThan === undefined
      ? []
      : [{ op: '>' as const, value: options.greaterThan }]),
    ...(options.greaterThanOrEqual === undefined
      ? []
      : [{ op: '>=' as const, value: options.greaterThanOrEqual }]),
    ...(options.lessThan === undefined ? [] : [{ op: '<' as const, value: options.lessThan }]),
    ...(options.lessThanOrEqual === undefined
      ? []
      : [{ op: '<=' as const, value: options.lessThanOrEqual }])
  ]
}

/** The RDN faceted category of a modifier (Appendix C). */
export type ModifierCategory =
  | 'Order'
  | 'Clamp'
  | 'Map'
  | 'Filter'
  | 'Substitute'
  | 'Generate'
  | 'Accumulate'
  | 'Scale'
  | 'Reinterpret'
  | 'Dispatch'

/** How an options key reads as notation and as a description. */
export interface OptionText<T = never> {
  readonly category: ModifierCategory
  readonly notation: (options: T) => string | undefined
  readonly describe: (options: T) => string[]
}
