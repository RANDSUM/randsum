/** One evaluation of a repeated notation: its pool and its total. */
export interface ExpectedResult {
  readonly pool: readonly number[]
  readonly total: number
}

/**
 * A single conformance test vector from the RANDSUM Dice Notation Specification
 * (Section 11.3). The vectors live in `vectors/v<version>.json`, which is the source
 * of truth; `schema/conformance.schema.json` describes the same shape.
 *
 * Required fields are present on every vector.
 * Optional fields are present only when relevant to the vector's category.
 */
export interface ConformanceVector {
  /** Stable integer identifier. Unique across all vectors in a version. */
  readonly id: number
  /** The dice notation string under test. */
  readonly notation: string
  /** Grouping category, such as 'dice_expressions' or 'error_cases'. */
  readonly category: string
  /** Spec section reference (e.g. '4.1', '6.5.4'). */
  readonly section: string
  /** Lowest conformance level that requires this vector. */
  readonly conformanceLevel: number
  /** The die values the initial pool rolls. Absent on error vectors. */
  readonly seedRolls?: readonly number[]
  /** Expected dice pool after all modifiers. Absent on error vectors. Null when indeterminate. */
  readonly expectedPool?: readonly (number | string)[] | null
  /** Expected total after all arithmetic. Absent on error vectors. Null when there is none. */
  readonly expectedTotal?: number | null
  /**
   * On a repeated notation (`xN`), in place of `expectedPool` and `expectedTotal`:
   * the pool and total of each evaluation, in order (Section 6.8.3).
   */
  readonly expectedResults?: readonly ExpectedResult[]
  /** Values consumed by rerolls, after `seedRolls`. */
  readonly rerollRolls?: readonly number[]
  /** Values consumed by explosions, after `rerollRolls`. */
  readonly explodeRolls?: readonly number[]
  /** Values consumed by compounding explosions, after `explodeRolls`. */
  readonly compoundRolls?: readonly number[]
  /** Values consumed by penetrating explosions, after `compoundRolls`. */
  readonly penetrateRolls?: readonly number[]
  /** Values on each explode-sequence die, last; each is the value on its own die. */
  readonly sequenceRolls?: readonly number[]
  /** Always `true` when present: the implementation MUST reject the notation. */
  readonly expectedError?: true
  /** Human-readable explanation for the expected error. */
  readonly errorDescription?: string
  /** Freeform note for unusual vector behavior. */
  readonly note?: string
  /**
   * What the result must satisfy when an implementation cannot replay `seedRolls`
   * (custom faces and draw dice depend on how it maps random numbers to faces
   * and shuffles): the pool has the expected size, every value is one of `faces`,
   * and with `distinct` no value repeats.
   */
  readonly unseeded?: {
    readonly faces: readonly (number | string)[]
    readonly distinct?: boolean
  }
}

/** The vector ids each conformance level requires (Section 10). */
export interface ConformanceLevels {
  readonly level1_core: readonly number[]
  readonly level2_vtt: readonly number[]
  readonly level3_extended: readonly number[]
  readonly level4_full: readonly number[]
  readonly errorCases: readonly number[]
}

/** Top-level shape of a conformance vectors file. */
export interface ConformanceFile {
  readonly $schema?: string
  readonly $id?: string
  readonly specVersion: string
  readonly conformanceLevels: ConformanceLevels
  readonly vectors: readonly ConformanceVector[]
}

/**
 * One die value a claim test replays: the face value, or for a notation whose
 * dice differ in size, a `[value, sides]` pair naming the size of the die drawn.
 * On a Custom Faces die (`d{...}`) the value is the face's 1-based position.
 */
export type ReplayedRoll = number | readonly [number, number]

/** How a claim is checked (Section 11.3). */
export type ClaimCheck = 'test' | 'declaration' | 'document'

/** One claim of the spec text, with how a conformance run checks it. */
export interface Claim {
  /** `<section>#<n>`, stable while the sentence is unchanged. */
  readonly id: string
  /** The sentence, table row, example line or grammar rule, as the spec states it. */
  readonly text: string
  /**
   * `test`: at least one claim test cites it. `declaration`: only the
   * implementation can state it (such as the quality of its random numbers), so
   * no test can. `document`: it describes the document, its files or its
   * references, not behavior an implementation shows.
   */
  readonly check: ClaimCheck
  /** Why a `declaration` or `document` claim has no test. */
  readonly reason?: string
}

/**
 * A test of one or more claims, run through the same adapter as the vectors.
 * - `roll`: replay `rolls` and compare each `expect*` field that is present.
 * - `reject`: the notation MUST be rejected, after replaying `rolls` where the
 *   error is found while rolling; with `expectDraws: 0`, before any die is rolled.
 * - `accept`: the notation is valid: rolled with the implementation's own random
 *   source, it gives a result, which must meet each `expect*` field present.
 * - `same`: every notation in `notations`, on the same `rolls`, gives the same
 *   result, or with `expectRejected` every one is rejected.
 */
export interface ClaimTest {
  /** Unique across the file, and never equal to a vector id (claim tests start at 10001). */
  readonly id: number
  /** The ids of the claims this test checks. */
  readonly claims: readonly string[]
  readonly kind: 'roll' | 'reject' | 'accept' | 'same'
  readonly notation?: string
  readonly notations?: readonly string[]
  /** The die values in the order they are drawn: the initial pool, then every die a modifier rolls. */
  readonly rolls?: readonly ReplayedRoll[]
  readonly expectPool?: readonly (number | string)[]
  /** `null` where there is no total (string faces). */
  readonly expectTotal?: number | null
  readonly expectResults?: readonly ExpectedResult[]
  readonly expectPoolSize?: number
  /** Every value in the pool is one of these. */
  readonly expectFaces?: readonly (number | string)[]
  /** No two dice in the pool show the same value. */
  readonly expectDistinct?: true
  /**
   * On a `same` test: every notation MUST be rejected. Without it, the first
   * notation must give a result, so a test cannot pass by comparing errors.
   */
  readonly expectRejected?: true
  /**
   * How many values the implementation draws from its random source. Checked only
   * when the adapter reports `draws`; otherwise the test is skipped, not failed.
   */
  readonly expectDraws?: number
  readonly note?: string
}

/** Every claim of one spec version and the tests that back them. */
export interface ClaimsFile {
  readonly $schema?: string
  readonly $id?: string
  readonly specVersion: string
  /** The spec text the claims come from, relative to this package. */
  readonly spec: string
  readonly claims: readonly Claim[]
  /** Ids of claims the spec no longer makes. Never handed out again. */
  readonly retired: readonly string[]
  readonly tests: readonly ClaimTest[]
}
