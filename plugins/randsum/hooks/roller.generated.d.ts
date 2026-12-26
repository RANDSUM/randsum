// Types for roller.generated.js: the slice of @randsum/roller's `roll` the
// /roll mod reads. Written by hand; scripts/build-plugin-roller.ts writes only
// the .js. Widen it here if register.ts starts reading more of a result.

export interface RollConfig {
  readonly randomFn?: () => number
}

export interface RollRecord {
  readonly notation: string
  readonly description: readonly string[]
  readonly initialRolls: readonly number[]
  readonly rolls: readonly number[]
  /** Null for dice with string faces, which have no total */
  readonly total: number | null
  readonly appliedTotal: number | null
  readonly steps: readonly { readonly kind: 'rolls' | 'arithmetic' }[]
  readonly parameters: { readonly key: string }
  readonly label?: string
}

/** A node of a roll's expression as it ran: the slice of RollExpression the mod reads. */
export interface RollExpression {
  readonly kind: 'dice' | 'number' | 'negate' | 'parenthesis' | 'operation' | 'multiplyTotal' | 'group'
  readonly operator?: '+' | '-' | '*' | '//' | '%'
  /** On a die expression: its record's `parameters.key` */
  readonly key?: string
  readonly notation: string
  readonly value: number | null
  readonly operand?: RollExpression
  readonly left?: RollExpression
  readonly right?: RollExpression
  readonly members?: readonly RollExpression[]
  /** On a group: its members' values */
  readonly initial?: readonly number[]
  /** On a group: each step's pool, the last being the members that count */
  readonly steps?: readonly { readonly pool: readonly number[] }[]
}

export interface RollResult {
  readonly rolls: readonly RollRecord[]
  readonly values: readonly (number | string)[]
  /** Null for dice with string faces, which have no total (RDN 4.2) */
  readonly total: number | null
  readonly expressions: readonly RollExpression[]
}

export declare function roll(...args: readonly (string | number | RollConfig)[]): RollResult
