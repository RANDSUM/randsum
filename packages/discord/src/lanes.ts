/**
 * The Lanes layout of `<randsum-roll-steps>`, drawn as text for Discord.
 *
 * On the site each die gets its own column, and a vertical line carries it
 * from the initial roll, through every step that touched it, down to a Result
 * row. Discord has no canvas, so this draws the same picture in a code block,
 * where a monospace grid keeps the columns straight:
 *
 *   5d6   1  2  3  1  1
 *   R{1}  4  ╎  │  3  6
 *   !     │  ╎  │  │  6→ 6→ 5
 *   L     │  2  │  │  │  │  │
 *   +2    │     │  │  │  │  │  +2
 *   ─────────────────────────────
 *   = 29  4     3  3  6  6  5  +2
 *   -# `R{1}` Reroll Exactly 1 · `!` Explode · `L` Drop Lowest 1 · `+2` Add
 *
 * The grid is `lanesText()` from `@randsum/ui/lanes-text`, drawn from
 * `timeline()`, the model the site draws,
 * so the two can never disagree about which die went where or what a row is
 * called: each row is labelled by the notation that made it, and the key
 * holds the words the site shows on hover.
 *
 * No colour: a code block has none that works everywhere, and colour on a
 * roll result means removal anyway. Structure carries the meaning instead. A
 * removed die's line is dashed (`╎`) down to the step that took it and it is
 * missing from Result; an explosion's dice are joined by plain arrows.
 */
import type { RollRecord } from '@randsum/roller'
import { lanesText } from '@randsum/ui/lanes-text'
import { timeline } from '@randsum/ui/timeline'

/**
 * The lanes for one pool, as the lines of a code block (fences included) with
 * the step key under it, or `undefined` when the grid is too wide to stay
 * straight on a phone. The grid itself is `@randsum/ui/lanes-text`'s.
 */
export function renderLanes(record: RollRecord): readonly string[] | undefined {
  const drawn = lanesText(record)
  if (drawn === undefined) return undefined
  const key = drawn.key.map(k => `\`${k.notation}\` ${k.label}`).join('  ·  ')
  return ['```', ...drawn.lines, '```', ...(key.length > 0 ? [`-# ${key}`] : [])]
}

/**
 * A game roll's dice as lanes, or `fallback` when lanes add nothing: a game
 * that rolls several pools (Daggerheart's Hope and Fear) names each pool
 * itself, a roll no step changed reads better as the game's own line
 * (`**1d20**  14`), and a grid too wide for a phone keeps that line too.
 */
export function lanesOr(
  result: { readonly rolls: readonly RollRecord[] },
  fallback: readonly string[]
): readonly string[] {
  const [only, ...rest] = result.rolls
  if (only === undefined || rest.length > 0 || !timeline(only).changed) return fallback
  return renderLanes(only) ?? fallback
}
