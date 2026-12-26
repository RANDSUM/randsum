import type { DiceNotation, RollExpression, RollRecord } from '@randsum/roller'
import { roll } from '@randsum/roller/roll'
import { isDiceNotation, validateNotation } from '@randsum/roller/validate'

export type NotationCheck =
  | { readonly kind: 'empty' }
  | { readonly kind: 'invalid'; readonly message: string; readonly position?: number }
  | { readonly kind: 'valid'; readonly description: string }

export interface RollResult {
  /** The roll's total, or null for dice with words on their faces, which have none */
  readonly total: number | null
  readonly records: readonly RollRecord[]
  /** How the records reach the total: each argument's expression as it ran */
  readonly expressions?: readonly RollExpression[]
  readonly notation: string
  readonly description: string
}

/** "Roll 4 6-sided dice, Drop lowest, Add 2": the roller's own lines, one clause each. */
export function describe(lines: readonly (readonly string[])[]): string {
  return lines.map(pool => pool.join(', ')).join(' + ')
}

// A trial roll can fail by chance (a unique pool that runs out of values), so
// notation is invalid only when every try fails the same way.
const TRIALS = 3

/**
 * `validateNotation` rejects notation that parses but cannot roll (`1d20L`
 * drops the only die) and says why. A trial roll remains as a backstop for
 * what only rolling shows, so the field can say why before Roll would fail.
 */
export function checkNotation(notation: string): NotationCheck {
  if (notation.trim().length === 0) return { kind: 'empty' }
  const validated = validateNotation(notation)
  if (!validated.valid) return invalid(notation, validated.error)
  const failure = trialRoll(validated.argument)
  if (failure !== null) return { kind: 'invalid', message: failure }
  return { kind: 'valid', description: describe(validated.description) }
}

/**
 * Why notation is invalid, in words. The roller says why and names the spec
 * section; the field keeps the why. A character the lexer cannot read, and
 * whitespace where none may fall, are named by their place instead.
 */
function invalid(
  notation: string,
  error: { readonly message: string; readonly position?: number }
): NotationCheck {
  const { position } = error
  const reason = withoutPreamble(error.message, notation).replace(/ \(Sections? [^)]*\)$/, '')
  if (position === undefined) return { kind: 'invalid', message: reason }
  if (reason.startsWith('Whitespace')) {
    const space = { at: position }
    while (space.at > 0 && /\s/.test(notation.charAt(space.at - 1))) space.at -= 1
    return {
      kind: 'invalid',
      message: `Take out the space at character ${space.at + 1}.`,
      position
    }
  }
  if (!reason.startsWith('Unexpected')) return { kind: 'invalid', message: reason, position }
  const char = notation.charAt(position)
  const message =
    char.length === 0
      ? 'The roll ends too soon.'
      : `Can’t read “${char}” at character ${position + 1}.`
  return { kind: 'invalid', message, position }
}

/** Drops the error's 'Invalid notation "4d6": ' or 'Modifier error for "drop": ' preamble. */
function withoutPreamble(message: string, notation?: string): string {
  const prefix = `Invalid notation "${notation ?? ''}": `
  if (notation !== undefined && message.startsWith(prefix)) return message.slice(prefix.length)
  return message.replace(/^[^:]*: /, '')
}

function trialRoll(notation: DiceNotation): string | null {
  const messages: string[] = []
  for (const _ of Array.from({ length: TRIALS })) {
    try {
      roll(notation)
      return null
    } catch (error) {
      messages.push(withoutPreamble(error instanceof Error ? error.message : String(error)))
    }
  }
  return messages[0] ?? null
}

/** Rolls notation that has already passed checkNotation. */
export function rollNotation(notation: string): RollResult | null {
  if (!isDiceNotation(notation)) return null
  try {
    const rolled = roll(notation)
    if (rolled.rolls.length === 0) return null
    return {
      total: rolled.total,
      records: rolled.rolls,
      expressions: rolled.expressions,
      notation,
      description: describe(rolled.rolls.map(r => r.description))
    }
  } catch {
    return null
  }
}
