// The shape every modifier module has. A module implements one or more lexicon
// features (`features`, as @randsum/notation-spec's lexicon names them) and the
// AST modifiers the parser makes of them (`types`): how it runs, what it records
// in the roll's trace, and the object form a roll record shows it in (`option`,
// a key of ModifierOptions), which the descriptions and notation are written from.
import type { ComparisonOptions, ModifierOptions } from '../../notation/types'
import type { ExplosionChain } from '../../types/modifiers'
import type { Condition, DieCore, Modifier, ModifierType } from '../ast'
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
  /** Its options-object form, merged into what the key holds already. */
  readonly toOptions: (
    m: ModifierOf<T>,
    current: unknown,
    core: DieCore
  ) => ModifierOptions[OptionKey]
}

/**
 * A condition list as ComparisonOptions, the options-object form (Section 5).
 * A list matches a value that any condition matches (Section 5.2), so an
 * operator written more than once keeps its widest bound: the least for `>` and
 * `>=`, the greatest for `<` and `<=` (`{>=3,>=5}` is `>=3`, Section 10.9.2).
 */
export function comparison(
  conditions: readonly Condition[],
  into: ComparisonOptions = {}
): ComparisonOptions {
  const out: ComparisonOptions = { ...into }
  for (const c of conditions) {
    switch (c.op) {
      case '>':
        out.greaterThan = Math.min(out.greaterThan ?? c.value, c.value)
        break
      case '>=':
        out.greaterThanOrEqual = Math.min(out.greaterThanOrEqual ?? c.value, c.value)
        break
      case '<':
        out.lessThan = Math.max(out.lessThan ?? c.value, c.value)
        break
      case '<=':
        out.lessThanOrEqual = Math.max(out.lessThanOrEqual ?? c.value, c.value)
        break
      default:
        out.exact = [...(out.exact ?? []), c.value]
    }
  }
  return out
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
