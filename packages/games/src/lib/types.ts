export type IntegerOrInput =
  | number
  | { readonly $input: string }
  | { readonly $input: string; readonly ifTrue: number; readonly ifFalse: number }

export type InputValue = number | string | boolean

export interface PoolDefinition {
  readonly sides?: IntegerOrInput
  /**
   * Custom die faces, mutually exclusive with `sides`. Numeric faces (e.g. `[-1, 0, 1]` for a
   * Fate/Fudge die) roll and sum as their values. String faces (e.g. `['fire', 'ice']`) are a
   * "table die" — use with `resolve: 'faces'` to return the rolled label as the result.
   */
  readonly faces?: readonly (number | string)[]
  readonly quantity?: IntegerOrInput
}

export interface PoolCondition {
  readonly pool?: 'preModify' | 'postModify'
  readonly countWhere: {
    readonly operator: '>' | '>=' | '<' | '<=' | '='
    readonly value: IntegerOrInput
  }
  readonly atLeast?: IntegerOrInput
  readonly atLeastRatio?: number
}

export interface TableRange {
  readonly result: string
  readonly min?: number
  readonly max?: number
  readonly exact?: number
  readonly poolCondition?: PoolCondition
}

export interface TableDefinition {
  readonly ranges: readonly TableRange[]
}

export interface Ref {
  readonly $ref: string
}

export type RefOrTableDefinition = Ref | TableDefinition

export interface DiceConfig {
  readonly pool: Ref | PoolDefinition
  readonly quantity?: IntegerOrInput
  readonly key?: string
}

export interface MarkDiceOperation {
  readonly operator: '>' | '>=' | '<' | '<=' | '='
  readonly value: IntegerOrInput
  readonly flag: string
}

export interface CapOperation {
  readonly min?: IntegerOrInput
  readonly max?: IntegerOrInput
}

export interface ModifyOperation {
  readonly keepHighest?: IntegerOrInput
  readonly keepLowest?: IntegerOrInput
  readonly add?: IntegerOrInput
  readonly cap?: CapOperation
  readonly markDice?: MarkDiceOperation
  readonly keepMarked?: string
}

export interface PostResolveModifyOperation {
  readonly add?: IntegerOrInput
}

export interface CountMatchingOperation {
  readonly operator: '>' | '>=' | '<' | '<=' | '='
  readonly value: IntegerOrInput
}

export interface ComparePoolOperation {
  readonly pools: readonly [string, string]
  readonly ties?: string
  readonly outcomes: Readonly<Record<string, string>>
}

export type ResultMappingLeaf =
  | { readonly $lookupResult: string; readonly fallback?: ResultMappingLeaf }
  | { readonly $foundTable: string }
  | { readonly $input: string }
  | { readonly expr: 'total' }

export interface RemoteTableLookupOperation {
  readonly url: string
  readonly dataPath?: string
  readonly find: {
    readonly field: string
    readonly input: string
    readonly errorMessage?: string
  }
  readonly tableField: string
  readonly resultMapping: Readonly<Record<string, ResultMappingLeaf>>
}

export type ResolveOperation =
  | 'sum'
  | 'faces'
  | { readonly countMatching: CountMatchingOperation }
  | { readonly tableLookup: RefOrTableDefinition }
  | { readonly comparePoolHighest: ComparePoolOperation }
  | { readonly comparePoolSum: ComparePoolOperation }
  | { readonly remoteTableLookup: RemoteTableLookupOperation }

export interface DegreeOfSuccessOperation {
  readonly criticalSuccess?: number
  readonly success?: number
  readonly failure?: number
  readonly criticalFailure?: number
}

export type ResultShape = 'numeric' | 'label'

export type OutcomeOperation =
  | { readonly ranges: readonly TableRange[]; readonly resultShape?: ResultShape }
  | { readonly degreeOfSuccess: DegreeOfSuccessOperation; readonly resultShape?: ResultShape }
  | { readonly tableLookup: RefOrTableDefinition; readonly resultShape?: ResultShape }

export interface Condition {
  readonly input: string
  readonly operator: '=' | '>' | '>=' | '<' | '<='
  readonly value: InputValue
}

export interface PipelineOverride {
  readonly dice?: DiceConfig | readonly DiceConfig[]
  readonly modify?: readonly ModifyOperation[]
  readonly resolve?: ResolveOperation
  readonly outcome?: OutcomeOperation | Ref
  readonly postResolveModifiers?: readonly PostResolveModifyOperation[]
}

export interface RollCase {
  readonly condition: Condition
  readonly override: PipelineOverride
}

export interface InputDeclaration {
  readonly type: 'integer' | 'string' | 'boolean'
  readonly minimum?: number
  readonly maximum?: number
  readonly default?: InputValue
  readonly enum?: readonly InputValue[]
  readonly optional?: boolean
  readonly description?: string
}

export interface ConditionalPool {
  readonly condition: Condition
  readonly pool: PoolDefinition | Ref
  readonly arithmetic: 'add' | 'subtract'
}

export interface DieCheckDef {
  readonly pool: number
  readonly field: 'final' | 'initial'
  readonly die: number
  readonly operator: '=' | '>' | '>=' | '<' | '<='
  readonly value: number
}

export type DetailsLeafDef =
  | { readonly $input: string; readonly default?: InputValue }
  | { readonly expr: 'diceTotal' | 'total' }
  | { readonly $pool: string; readonly field: 'total' }
  | { readonly $conditionalPool: string; readonly field: 'total' }
  | { readonly $dieCheck: DieCheckDef }

export type DetailsFieldDef =
  | DetailsLeafDef
  | Readonly<Record<string, DetailsLeafDef>>
  | {
      readonly when: { readonly input: string }
      readonly value: Readonly<Record<string, DetailsLeafDef>>
    }

/** A headline: one line, or one per success, failure and no target. `${total}` is the roll's total. */
export type AnnounceHeadline =
  | string
  | { readonly default: string; readonly success?: string; readonly failure?: string }

export interface AnnounceResult {
  readonly headline: AnnounceHeadline
  /** Changes to named resources this outcome makes: `{ "hope": 1, "stress": -1 }`. */
  readonly effects?: Readonly<Record<string, number>>
  /** The outcome succeeds whatever the target (Daggerheart's critical). */
  readonly alwaysSucceeds?: boolean
}

/** What the rules say about each result: its headline, its effects, and success against a target. */
export interface AnnounceDefinition {
  /** The integer input a roll is compared against, and how. Absent input: no success or margin. */
  readonly target?: {
    readonly input: string
    readonly operator: '>=' | '>'
  }
  /** A boolean input that, when true, cancels every effect (Daggerheart's reaction rolls). */
  readonly effectsOff?: { readonly input: string }
  readonly results: Readonly<Record<string, AnnounceResult>>
}

export interface RollDefinition {
  readonly inputs?: Readonly<Record<string, InputDeclaration>>
  readonly dice?: DiceConfig | readonly DiceConfig[]
  readonly dicePools?: Readonly<Record<string, DiceConfig>>
  readonly conditionalPools?: Readonly<Record<string, ConditionalPool>>
  readonly modify?: readonly ModifyOperation[]
  readonly postResolveModifiers?: readonly PostResolveModifyOperation[]
  readonly resolve: ResolveOperation
  readonly outcome?: OutcomeOperation | Ref
  readonly when?: readonly RollCase[]
  readonly details?: Readonly<Record<string, DetailsFieldDef>>
  readonly announce?: AnnounceDefinition
}

export interface RandSumSpec {
  readonly $schema: string
  readonly name: string
  readonly shortcode: string
  readonly version?: string
  readonly game_url: string
  readonly srd_url?: string
  readonly pools?: Readonly<Record<string, PoolDefinition>>
  readonly tables?: Readonly<Record<string, TableDefinition>>
  readonly outcomes?: Readonly<Record<string, OutcomeOperation>>
  /** Single default roll, exported as `roll`. Mutually exclusive with `rolls` (exactly one is required). */
  readonly roll?: RollDefinition
  /**
   * Multiple named rolls. Each key is exported as its own roll function (e.g. `action`,
   * `resistance`). Keys must be valid JS identifiers. Mutually exclusive with `roll`.
   */
  readonly rolls?: Readonly<Record<string, RollDefinition>>
}

export type { GameRollResult } from '../types'
