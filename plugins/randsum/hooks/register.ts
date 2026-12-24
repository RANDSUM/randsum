import type { Register } from 'claude-code'

import { roll } from './roller.generated.js'
import type { RollExpression, RollResult } from './roller.generated.js'

/**
 * The randsum plugin's mod: `/roll <notation>` rolls with the real RANDSUM
 * engine on the person's machine, with no model turn. The result prints at
 * once, pins as the plugin's status line, and reaches Claude as a hidden note,
 * so a player rolls their own dice and Claude reacts to the number instead of
 * rolling for them. Interpreting a roll for a game stays with the skills and
 * the MCP server.
 */

const DEFAULT_NOTATION = '1d20'

/**
 * `/roll` arguments as roll() arguments: `1d20 + 5, 2d6` is `['1d20+5', '2d6']`.
 * Spaces around an operator join its sides; other spaces and commas separate rolls.
 */
export function parseArgs(args: string): readonly string[] {
  const parts = args
    .replace(/\s*([+\-*/%])\s*/g, '$1')
    .split(/[\s,]+/)
    .filter(part => part.length > 0)
  return parts.length > 0 ? parts : [DEFAULT_NOTATION]
}

const list = (values: readonly unknown[]): string => values.join(', ')

/**
 * How the pools reach the total, where they cannot say it themselves: one
 * line per operation or pool group (`(1d8+4)*2 = 20`, `{4d6,3d8}K [16, 13] keeps
 * [16] = 16`). None for a plain sum, whose pools already add up to the total.
 */
export function workings(result: RollResult): readonly string[] {
  const children = (e: RollExpression): readonly RollExpression[] =>
    [e.operand, e.left, e.right, ...(e.members ?? [])].flatMap(c => (c === undefined ? [] : [c]))
  const dice = (e: RollExpression): boolean => e.kind === 'dice' || children(e).some(dice)
  // Parentheses, pool groups and dice times dice: no record can show them
  const structured = (e: RollExpression): boolean =>
    e.kind === 'group' ||
    e.kind === 'parenthesis' ||
    (e.kind === 'operation' &&
      e.operator !== '+' &&
      e.operator !== '-' &&
      e.left !== undefined &&
      e.right !== undefined &&
      dice(e.left) &&
      dice(e.right)) ||
    children(e).some(structured)
  // A number, a product or a division, which records hold as steps only when all of it fits them
  const arithmetic = (e: RollExpression): boolean =>
    e.kind === 'multiplyTotal' ||
    (e.kind === 'operation' &&
      ((e.operator !== '+' && e.operator !== '-') ||
        e.left?.kind === 'number' ||
        e.right?.kind === 'number')) ||
    children(e).some(arithmetic)
  const keys = (e: RollExpression): readonly string[] =>
    e.kind === 'dice' && e.key !== undefined ? [e.key] : children(e).flatMap(keys)
  const stepped = (e: RollExpression): boolean => {
    const own = new Set(keys(e))
    return result.rolls.some(
      r => own.has(r.parameters.key) && r.steps.some(s => s.kind === 'arithmetic')
    )
  }
  const needed = result.expressions.filter(e => structured(e) || (!stepped(e) && arithmetic(e)))
  const lines: string[] = []
  const walk = (e: RollExpression): void => {
    for (const child of [e.operand, e.left, e.right, ...(e.members ?? [])]) {
      if (child !== undefined) walk(child)
    }
    if (e.kind === 'group') {
      const initial = e.initial ?? []
      const kept = e.steps?.at(-1)?.pool ?? initial
      const keeps = kept.length === initial.length ? '' : ` keeps [${list(kept)}]`
      lines.push(`${e.notation} [${list(initial)}]${keeps} = ${e.value}`)
    } else if (e.kind === 'operation' || e.kind === 'negate' || e.kind === 'multiplyTotal') {
      lines.push(`${e.notation} = ${e.value}`)
    }
  }
  for (const e of needed) walk(e)
  return lines
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'roll',
      description: 'Roll dice yourself with RANDSUM, e.g. /roll 4d6L or /roll 1d20+5',
      argumentHint: '[notation]'
    })
    return next(e)
  })

  on('command.run', { command: 'roll' }, ($, e) => {
    // `args` is "" when nothing was typed, but a plugin's $.command.run can leave it out.
    const notations = parseArgs(e.args ?? '')
    const asked = notations.join(' ')
    try {
      const result = roll(...notations)
      const groups = result.rolls.map(record => {
        const dropped = record.initialRolls.length !== record.rolls.length
        const kept = `[${list(record.rolls)}]`
        return dropped
          ? `${record.notation} ${kept} from [${list(record.initialRolls)}]`
          : `${record.notation} ${kept}`
      })
      groups.push(...workings(result))
      const line = `${asked} = ${result.total}`
      $.ui.status(`Last roll: ${line}`)
      return {
        text: `${line}\n${groups.join('\n')}`,
        context: [
          `The user rolled ${asked} themselves with the RANDSUM /roll command: total ${result.total}; ${groups.join('; ')}. This is their roll, made outside the conversation with a real random number generator. Use this result as rolled and do not reroll it.`
        ]
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)
      return {
        text: `Could not roll ${asked}: ${reason}\nNotation reference: https://notation.randsum.dev/`
      }
    }
  })
}
