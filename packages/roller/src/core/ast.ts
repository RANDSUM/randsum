// The parsed form of RDN notation: one expression tree, every node with the span
// of notation it came from. Alternative spellings (Section 8.9) are rewritten to
// the RDN modifiers they stand for while parsing, so everything after the parser
// sees one vocabulary.

/** Offsets into the notation string: `notation.slice(start, end)` is the node's text. */
export interface Span {
  readonly start: number
  readonly end: number
}

export type Comparator = '>' | '>=' | '<' | '<=' | '='

/** One condition of a condition list (Section 5). A bare integer is `=` except in Cap. */
export interface Condition {
  readonly op: Comparator
  readonly value: number
  /** What a die that matches counts, written `*W`: Count alone takes one (Section 8.8.1). */
  readonly weight?: number
}

/** What a die can show (Section 4). */
export type DieCore =
  | {
      /** Standard (`NdS`), percentile (`d%`) and draw (`DDN`) dice: faces 1 to `sides`. */
      readonly type: 'numbered'
      readonly quantity: number
      readonly sides: number
      readonly draw: boolean
      /** Written `d%`. */
      readonly percentile?: true
    }
  | {
      /** Custom Faces and the dice that de-alias to them (Fate, Zero-Bias, Coin). */
      readonly type: 'faces'
      readonly quantity: number
      readonly faces: readonly (number | string)[]
      readonly alias?: 'fate' | 'zero-bias' | 'coin'
    }

/** A modifier in its RDN form, as it runs (Section 6). */
export type ModifierKind =
  | { readonly type: 'cap'; readonly conditions: readonly Condition[] }
  | {
      readonly type: 'replace'
      readonly rules: readonly { readonly from: Condition; readonly to: number }[]
    }
  | {
      readonly type: 'reroll'
      readonly conditions: readonly Condition[]
      /** At most this many dice are rerolled (`R{..}N`). */
      readonly limit?: number
      /** Reroll Once: each matching die is rerolled one time (Section 6.7.3). */
      readonly once: boolean
    }
  | { readonly type: 'explode'; readonly conditions?: readonly Condition[] }
  | { readonly type: 'explodeOnce'; readonly conditions?: readonly Condition[] }
  | {
      readonly type: 'explodeLimit'
      readonly limit: number
      readonly conditions?: readonly Condition[]
    }
  | {
      readonly type: 'compound' | 'penetrate'
      /** Rolls added at most; 0 is until the safety limit (Section 9.1). */
      readonly depth: number
      readonly conditions?: readonly Condition[]
    }
  | {
      readonly type: 'explodeSequence'
      readonly sizes: readonly number[] | 'inflation' | 'reduction'
    }
  | { readonly type: 'wild' }
  | { readonly type: 'unique'; readonly except: readonly number[] }
  | { readonly type: 'drop'; readonly end: 'lowest' | 'highest'; readonly count: number }
  | { readonly type: 'dropWhere'; readonly conditions: readonly Condition[] }
  | { readonly type: 'keep'; readonly end: 'highest' | 'lowest'; readonly count: number }
  | { readonly type: 'keepMiddle'; readonly count: number }
  | {
      readonly type: 'count' | 'subtractFailures' | 'deductFailures'
      readonly conditions: readonly Condition[]
    }
  | { readonly type: 'margin' | 'marginBelow'; readonly target: number }
  | { readonly type: 'sort'; readonly order: 'ascending' | 'descending' }

export type ModifierType = ModifierKind['type']

export type Modifier = ModifierKind & {
  readonly span: Span
  /** The modifier as written, alternative spellings included. */
  readonly text: string
  /**
   * The RDN flag it is, when it was written with no operand (`!`, `!!`, `U`, `W`):
   * a flag may be written twice to the same effect (Section 6.9).
   */
  readonly flag?: string
}

export type BinaryOperator = '+' | '-' | '*' | '/' | '//' | '%'

export type FunctionName = 'floor' | 'ceil' | 'round' | 'abs'

export type Expression =
  | DiceNode
  | {
      readonly type: 'number'
      readonly value: number
      readonly span: Span
    }
  | {
      readonly type: 'unary'
      readonly op: '+' | '-'
      readonly operand: Expression
      readonly span: Span
    }
  | {
      readonly type: 'binary'
      /** `/` is exact division, only within a rounding function's argument (Section 5.4). */
      readonly op: BinaryOperator
      readonly left: Expression
      readonly right: Expression
      readonly span: Span
    }
  | {
      /** `floor(x)`, `ceil(x)`, `round(x)` and `abs(x)` (Section 5.4). */
      readonly type: 'function'
      readonly name: FunctionName
      readonly argument: Expression
      readonly span: Span
    }
  | {
      readonly type: 'paren'
      readonly inner: Expression
      readonly span: Span
    }
  | GroupNode

/** A die expression: a die core, its modifiers and its annotation. */
export interface DiceNode {
  readonly type: 'dice'
  readonly core: DieCore
  /** In written order, merged flags written once (Section 6.9). */
  readonly modifiers: readonly Modifier[]
  readonly annotation?: string
  readonly span: Span
}

/** A pool group (Section 8.10): its members' totals form its pool. */
export interface GroupNode {
  readonly type: 'group'
  readonly members: readonly Expression[]
  readonly modifiers: readonly Modifier[]
  readonly span: Span
}

/** A whole notation: its expression and how many times it is evaluated (Section 6.8.3). */
export interface Notation {
  readonly source: string
  readonly expression: Expression
  readonly repeat: number
}
