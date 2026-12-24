/** The shape of @randsum/notation-spec's lexicon file (schema/lexicon.schema.json). */
export interface Lexicon {
  readonly $schema?: string
  readonly $id?: string
  readonly specVersion: string
  readonly description: string
  readonly whitespace: readonly string[]
  readonly operands: Readonly<Record<string, { readonly abnf: string; readonly pattern: string }>>
  readonly features: readonly LexiconFeature[]
  readonly tokens: readonly LexiconToken[]
}

export interface LexiconFeature {
  readonly name: string
  readonly status: 'primitive' | 'alias' | 'macro' | 'directive'
  readonly aliasOf?: string
  readonly stage: 1 | 2 | 3
  readonly verb: string
  readonly channel: 'pool' | 'total'
  readonly priority: number
}

export type TokenKind =
  'die' | 'modifier' | 'alternative' | 'operator' | 'group' | 'directive' | 'annotation'

export interface LexiconToken {
  readonly rule: string
  readonly abnfRule?: string
  readonly kind: TokenKind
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
  readonly note?: string
}
