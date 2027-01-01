/**
 * The lexer's part of @randsum/notation-spec's lexicon file
 * (schema/lexicon.schema.json), as scripts/gen-lexicon.ts writes it: the file's
 * `tokens` are `lexemes` here.
 */
export interface Lexicon {
  readonly specVersion: string
  readonly whitespace: readonly string[]
  /** Letters, symbols and names no notation may use yet (Section 4.5). */
  readonly reserved: {
    readonly letters: readonly string[]
    readonly symbols: readonly string[]
    readonly names: readonly string[]
    readonly note?: string
  }
  readonly operands: Readonly<Record<string, { readonly abnf: string; readonly pattern: string }>>
  readonly features: readonly LexiconFeature[]
  readonly lexemes: readonly LexiconEntry[]
}

export interface LexiconFeature {
  readonly name: string
  readonly status: 'primitive' | 'alias' | 'macro' | 'directive'
  readonly aliasOf?: string
  readonly stage: 1 | 2 | 3
  readonly verb: string
  readonly channel: 'pool' | 'total'
  readonly section: string
}

export type LexemeKind =
  | 'die'
  | 'modifier'
  | 'alternative'
  | 'operator'
  | 'group'
  | 'directive'
  | 'annotation'
  | 'function'

export interface LexiconEntry {
  readonly rule: string
  readonly abnfRule?: string
  readonly kind: LexemeKind
  readonly feature: string
  readonly literals: readonly string[]
  readonly operand: string
  readonly level: 1 | 2 | 3 | 4
  readonly section: string
  readonly notBefore?: readonly string[]
  readonly rejectBefore?: readonly string[]
  readonly after?: readonly string[]
  readonly trailing?: true
  readonly rdn?: Readonly<Record<string, string>>
  readonly defaultTarget?: 'lowest' | 'highest' | Readonly<Record<string, 'lowest' | 'highest'>>
}
