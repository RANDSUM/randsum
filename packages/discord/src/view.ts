/**
 * The reply renderer: every roll becomes one Components V2 container.
 *
 *   ## Success with Hope                 <- headline (Reroll button beside it)
 *   +1 Hope                              <- consequence: what it changes
 *   **Modifier** +2  ·  **Total** 15     <- facts, one line
 *   ────────────────────────────────
 *   the dice: lanes, or one line a step <- body
 *   -# 2d12 9 / 4 +2 = 15 · Dice by RANDSUM   <- derivation and footer
 *
 * Commands say what to show; this decides how, so colours, shapes and limits
 * are decided once.
 */
import type { RollRecord } from '@randsum/roller'
import {
  ButtonBuilder,
  ContainerBuilder,
  SectionBuilder,
  SeparatorBuilder,
  TextDisplayBuilder
} from '@discordjs/builders'
import { ButtonStyle, ComponentType, SeparatorSpacingSize } from 'discord-api-types/v10'
import { CUSTOM_ID_LIMIT } from './reroll'

/** The attribution every reply ends with, unless a bot names its own. */
export const DEFAULT_FOOTER = 'Dice by RANDSUM'

/**
 * A single Text Display caps at 4000 characters, and `setContent` throws rather
 * than truncating — so an over-long body reaches the user as the dispatcher's
 * "Something went wrong" instead of a roll.
 *
 * Reachable without crafting: the roller allows 1000 dice per pool, and a pool
 * of four-digit faces renders past 4000 well before that.
 */
export const TEXT_DISPLAY_LIMIT = 4000

export function clampContent(content: string, limit: number = TEXT_DISPLAY_LIMIT): string {
  if (content.length <= limit) return content
  const notice = '\n-# …truncated'
  return content.slice(0, Math.max(1, limit - notice.length)) + notice
}

/**
 * Everything Discord counts against the ~4000-character message budget.
 *
 * Measured from the built container rather than estimated from its inputs: the
 * previous guard charged a flat 160 per container for headline, facts and
 * derivation, and a headline that echoes a long notation runs to 685 on its
 * own. That estimate let an 8416-character message through.
 */
export function measureContainer(container: ContainerBuilder): number {
  const walk = (node: unknown): number => {
    if (node === null || typeof node !== 'object') return 0
    const own =
      'type' in node && node.type === ComponentType.TextDisplay && 'content' in node
        ? String(node.content).length
        : 0
    return (
      own +
      Object.values(node).reduce<number>(
        (sum, value) =>
          sum +
          (Array.isArray(value) ? value.reduce<number>((a, v) => a + walk(v), 0) : walk(value)),
        0
      )
    )
  }

  return walk(container.toJSON())
}

/** A label/value pair — the replacement for an inline embed field. */
export interface ViewFact {
  readonly label: string
  readonly value: string
}

export interface RollContainerOptions {
  /** Accent bar colour. Drives outcome tier, never a per-command constant. */
  readonly accent: number
  /** The outcome, in the game's own vocabulary. Rendered as an `##` header. */
  readonly headline: string
  /** What the outcome means mechanically. One or two sentences. */
  readonly consequence?: string
  /** Pre-rendered body lines — usually `renderTrace`, sometimes a plain list. */
  readonly body?: readonly string[]
  /** Label/value pairs shown as one ` · ` separated line above the body. */
  readonly facts?: readonly ViewFact[]
  /** The audit line: how the total was arrived at. Rendered as `-#` subtext. */
  readonly derivation?: string
  /** Encoded reroll state. Omitted — with the button — when over the id limit. */
  readonly rerollId?: string | undefined
  /**
   * Clamp the body to this many characters instead of the Text Display limit.
   *
   * A single pool can exceed the whole-message budget on its own, and there is
   * no later pool to drop — so the only lever left is the body itself.
   */
  readonly bodyBudget?: number
  /** The attribution at the end of the audit line. Default {@link DEFAULT_FOOTER}. */
  readonly footer?: string
}

/** Joins label/value pairs into the single line that replaces the field grid. */
export function renderFacts(facts: readonly ViewFact[]): string {
  return facts.map(fact => `**${fact.label}** ${fact.value}`).join('  ·  ')
}

/** The kept dice and the arithmetic as a sum: `4 + 3 - 2 + 5`. */
export function formatAsMath(rolls: readonly number[], delta = 0): string {
  const terms = rolls.map((n, i) => {
    if (i === 0) return String(n)
    return n < 0 ? `- ${Math.abs(n)}` : `+ ${n}`
  })
  if (delta > 0) terms.push(`+ ${delta}`)
  if (delta < 0) terms.push(`- ${Math.abs(delta)}`)
  return terms.join(' ')
}

/** The parts of a roll record the trace reads. */
export type TraceableRollRecord = Pick<RollRecord, 'steps' | 'rolls' | 'total'>

/**
 * Renders one roll record as trace lines: what was rolled, what each modifier
 * removed and added, and the final arithmetic.
 *
 * The step model is the record's own `steps`, the one `<randsum-roll-steps>`
 * draws on the web.
 *
 * Removed dice are struck through, added dice bold, unchanged dice plain, which
 * the same kept / removed / added die variants `<randsum-roll-steps>` uses.
 */
export function renderTrace(record: TraceableRollRecord): readonly string[] {
  const lines = record.steps.flatMap((step, row) => {
    const heading = row === 0 ? 'Rolled' : step.description
    if (step.kind === 'arithmetic') return [`**${heading}**  ${step.notation}`]
    const dice = [
      ...step.removed.map(value => `~~${value}~~`),
      ...step.added.map(value => `**${value}**`),
      ...step.unchanged.map(value => String(value))
    ]
    return dice.length > 0 ? [`**${heading}**  ${dice.join(' ')}`] : []
  })
  // Word dice have no total, so no sum line
  if (record.steps.length <= 1 || record.total === null) return lines
  const sum = record.rolls.reduce((acc, value) => acc + value, 0)
  return [...lines, `${formatAsMath(record.rolls, record.total - sum)}  **= ${record.total}**`]
}

/**
 * Builds one container. Commands describe *what* to say; this decides how.
 *
 * The reroll button is attached as a `Section` accessory beside the headline
 * rather than in an action row, so it sits next to the total instead of
 * stranded beneath the dice. It used to sit beside the body, but an accessory
 * narrows its section, and on a phone that wrapped the dice lanes' code block
 * and broke every column.
 */
export function rollContainer(options: RollContainerOptions): ContainerBuilder {
  const container = new ContainerBuilder().setAccentColor(options.accent)

  const headline = new TextDisplayBuilder().setContent(clampContent(`## ${options.headline}`))
  const rerollable = options.rerollId !== undefined && options.rerollId.length <= CUSTOM_ID_LIMIT

  if (rerollable) {
    container.addSectionComponents(
      new SectionBuilder().addTextDisplayComponents(headline).setButtonAccessory(
        new ButtonBuilder()
          .setCustomId(options.rerollId ?? '')
          .setLabel('Reroll')
          .setStyle(ButtonStyle.Secondary)
      )
    )
  } else {
    container.addTextDisplayComponents(headline)
  }

  if (options.consequence !== undefined && options.consequence.length > 0) {
    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(clampContent(options.consequence))
    )
  }

  if (options.facts !== undefined && options.facts.length > 0) {
    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(clampContent(renderFacts(options.facts)))
    )
  }

  const body = options.body ?? []
  if (body.length > 0) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    )

    container.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        clampContent(body.join('\n'), options.bodyBudget ?? TEXT_DISPLAY_LIMIT)
      )
    )
  }

  const footer = options.footer ?? DEFAULT_FOOTER
  const derivation =
    options.derivation !== undefined && options.derivation.length > 0
      ? `${options.derivation} · ${footer}`
      : footer

  container.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(clampContent(`-# ${derivation}`))
  )

  return container
}
