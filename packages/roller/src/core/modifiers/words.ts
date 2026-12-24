// Wording shared by the modifiers' notation and descriptions.
import type { ComparisonOptions } from '../../notation/types'

export function formatComparisonNotation({
  greaterThan,
  greaterThanOrEqual,
  lessThan,
  lessThanOrEqual,
  exact
}: ComparisonOptions): string[] {
  const notations: string[] = []

  if (exact?.length) notations.push(...exact.map(String))
  if (greaterThanOrEqual !== undefined) notations.push(`>=${greaterThanOrEqual}`)
  if (greaterThan !== undefined) notations.push(`>${greaterThan}`)
  if (lessThanOrEqual !== undefined) notations.push(`<=${lessThanOrEqual}`)
  if (lessThan !== undefined) notations.push(`<${lessThan}`)

  return notations
}

/**
 * Parses a condition string (the `{...}` body of a condition modifier, e.g. for `C{...}`,
 * `R{...}`, `#{...}`) into comparison options.
 *
 * Comma separates conditions, and a die matches when ANY of them holds (RDN 5.2):
 * `{>=7,<3}` matches a die that is 7 or more, or below 3. Bare numbers and `=N`
 * gather in the `exact` list. An operator written twice keeps the bound that
 * matches more, which is what OR means: `{>2,>4}` is `{>2}`.
 *
 * @example
 * parseComparisonNotation('5,10')    // { exact: [5, 10] } — 5 or 10
 * parseComparisonNotation('>=5,<=10') // { greaterThanOrEqual: 5, lessThanOrEqual: 10 } — range
 */
export function parseComparisonNotation(conditionString: string): ComparisonOptions {
  const content = conditionString.replace(/[{}]/g, '')
  const parts = content.split(',').filter(Boolean)

  const result: ComparisonOptions = {}
  const exact: number[] = []

  for (const part of parts) {
    if (part.startsWith('>=')) {
      const num = Number(part.slice(2))
      if (!isNaN(num)) result.greaterThanOrEqual = Math.min(num, result.greaterThanOrEqual ?? num)
    } else if (part.startsWith('<=')) {
      const num = Number(part.slice(2))
      if (!isNaN(num)) result.lessThanOrEqual = Math.max(num, result.lessThanOrEqual ?? num)
    } else if (part.startsWith('>')) {
      const num = Number(part.slice(1))
      if (!isNaN(num)) result.greaterThan = Math.min(num, result.greaterThan ?? num)
    } else if (part.startsWith('<')) {
      const num = Number(part.slice(1))
      if (!isNaN(num)) result.lessThan = Math.max(num, result.lessThan ?? num)
    } else if (part.startsWith('=')) {
      const num = Number(part.slice(1))
      if (!isNaN(num)) exact.push(num)
    } else {
      const num = Number(part)
      if (!isNaN(num)) {
        exact.push(num)
      }
    }
  }

  if (exact.length > 0) {
    result.exact = exact
  }

  return result
}

/** `a`, `a or b`, `a, b or c`: the canonical descriptions' list of alternatives. */
export function listOr(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`
}

/** `a`, `a and b`, `a, b and c`. */
export function listAnd(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** `die` or `dice`, for a count. */
export const dieWord = (count: number): string => (count === 1 ? 'die' : 'dice')

/**
 * A condition list as the canonical descriptions read it (RDN Section 10.9.2):
 * `showing` and then the exact values, `N or more`, `more than N`, `N or less`
 * and `less than N`, in that order: `{1,2,>5}` reads "showing 1 or 2, or more
 * than 5". Empty when there is no condition.
 */
export function showing({
  exact,
  greaterThanOrEqual,
  greaterThan,
  lessThanOrEqual,
  lessThan
}: ComparisonOptions): string {
  const parts = [
    ...(exact?.length ? [listOr(exact.map(String))] : []),
    ...(greaterThanOrEqual === undefined ? [] : [`${greaterThanOrEqual} or more`]),
    ...(greaterThan === undefined ? [] : [`more than ${greaterThan}`]),
    ...(lessThanOrEqual === undefined ? [] : [`${lessThanOrEqual} or less`]),
    ...(lessThan === undefined ? [] : [`less than ${lessThan}`])
  ]
  if (parts.length === 0) return ''
  const last = parts[parts.length - 1]
  return parts.length === 1
    ? `showing ${last}`
    : `showing ${parts.slice(0, -1).join(', ')}, or ${last}`
}
