import { ValidationError } from '../../errors'

/**
 * Upper bound for the number of dice in a single pool.
 * Protects against unbounded allocation / CPU from user-supplied `quantity`.
 */
export const MAX_QUANTITY = 10000

/**
 * Upper bound for the number of sides on a die.
 * Protects against unbounded ranges in downstream modifier logic and RNG.
 */
export const MAX_SIDES = 1_000_000

/**
 * Upper bound for the die rolls one call to `roll()` can make (RDN 9.4): the dice
 * of every pool and every repeat before modifiers, and separately every random
 * value drawn, explosions and rerolls included. `10000d6x100` is at the bound.
 */
export const MAX_TOTAL_ROLLS = 1_000_000

/** Reject a roll whose dice, counted across pools and repeats, pass MAX_TOTAL_ROLLS. */
export function validateTotalRolls(quantities: readonly number[]): void {
  const total = quantities.reduce((sum, quantity) => sum + quantity, 0)
  if (total > MAX_TOTAL_ROLLS) {
    throw new ValidationError(
      `the roll asks for ${total} dice across its pools and repeats, over the maximum of ${MAX_TOTAL_ROLLS}`,
      { path: 'quantity', value: total }
    )
  }
}

export function validateInteger(value: number, name: string): asserts value is number {
  if (!Number.isInteger(value)) {
    throw new ValidationError(`${name} must be an integer, received: ${value}`, {
      path: name,
      value
    })
  }
}

export function validateMaxQuantity(value: number): void {
  if (value > MAX_QUANTITY) {
    throw new ValidationError(`quantity ${value} exceeds maximum of ${MAX_QUANTITY}`, {
      path: 'quantity',
      value
    })
  }
}

export function validateMaxSides(value: number): void {
  if (value > MAX_SIDES) {
    throw new ValidationError(`sides ${value} exceeds maximum of ${MAX_SIDES}`, {
      path: 'sides',
      value
    })
  }
}

export function validateRange(value: number, min: number, max: number, name: string): void {
  if (value < min || value > max) {
    throw new ValidationError(`${name} must be between ${min} and ${max}, received: ${value}`, {
      path: name,
      value
    })
  }
}

export function validateNonNegative(value: number, name: string): void {
  if (value < 0) {
    throw new ValidationError(`${name} must be non-negative, received: ${value}`, {
      path: name,
      value
    })
  }
}

export function validateFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) {
    throw new ValidationError(`${name} must be a finite number, received: ${value}`, {
      path: name,
      value
    })
  }
}

export function validateGreaterThan(value: number, threshold: number, name: string): void {
  if (value <= threshold) {
    throw new ValidationError(`${name} must be greater than ${threshold}, received: ${value}`, {
      path: name,
      value
    })
  }
}
