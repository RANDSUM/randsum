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

/** Brackets whose contents are one part of a roll: faces, conditions, labels, groups. */
const CLOSERS: Readonly<Record<string, string>> = { '{': '}', '[': ']', '(': ')' }

/** Operators, around which spaces join a roll's terms: `1d20 + 5`. */
const OPERATOR = /[+\-*/%]/

/**
 * What a new roll starts with after a space: a number, a die (`d20`, `d%`,
 * `dF`, `g6`, `z6`, `DD6`), a group or parentheses. Not `d{`: after a space it
 * is a drop condition (`4d6 D{<2}`) of the roll before, so a die of custom
 * faces (`d{fire,ice}`) after another roll needs a comma.
 */
const ROLL_START = /^(?:\d|[dD][\d%F]|[gGzZ]\d|DD\d|[{(])/

/** Whether a roll so far ends in an operator: `1d20 +`, `4d6 %`, but not the `%` of `d%`. */
const endsInOperator = (roll: string): boolean =>
  OPERATOR.test(roll.at(-1) ?? '') && !/[dD]%$/.test(roll)

/**
 * `/roll` arguments as roll() arguments: `1d20 + 5, 2d6` is `['1d20+5', '2d6']`.
 * Only commas and spaces outside braces, brackets and parentheses separate
 * rolls, so `4d6R{1,2}`, `{4d6,3d8}K`, `2d6[fire damage]` and `2d{fire, ice}`
 * stay whole. A space separates rolls only before the start of a new roll;
 * elsewhere (`1d20 + 5`, `4d6 L`) it joins the parts it sits between.
 */
export function parseArgs(args: string): readonly string[] {
  const rolls: string[] = []
  const state = { current: '', open: [] as string[] }
  const chars = [...args]
  const finish = (): void => {
    if (state.current.length > 0) rolls.push(state.current)
    state.current = ''
  }
  chars.forEach((char, i) => {
    const closer = state.open.at(-1)
    if (closer !== undefined) {
      // Inside brackets everything is the roll's own: spaces, commas, operators.
      state.current += char
      if (char === closer) state.open.pop()
      else if (CLOSERS[char] !== undefined) state.open.push(CLOSERS[char])
      return
    }
    if (CLOSERS[char] !== undefined) {
      state.open.push(CLOSERS[char])
      state.current += char
      return
    }
    if (char === ',') return finish()
    if (/\s/.test(char)) {
      const rest = chars
        .slice(i + 1)
        .join('')
        .trimStart()
      const joins = endsInOperator(state.current) || OPERATOR.test(rest.charAt(0))
      if (!joins && ROLL_START.test(rest)) finish()
      return
    }
    state.current += char
  })
  finish()
  return rolls.length > 0 ? rolls : [DEFAULT_NOTATION]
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
      // Dice with words on their faces have no total (RDN 4.2): say what they show
      const shown = result.total === null ? list(result.values) : String(result.total)
      const line = `${asked} = ${shown}`
      $.ui.status(`Last roll: ${line}`)
      const outcome = result.total === null ? `the dice show ${shown}` : `total ${shown}`
      return {
        text: `${line}\n${groups.join('\n')}`,
        context: [
          `The user rolled ${asked} themselves with the RANDSUM /roll command: ${outcome}; ${groups.join('; ')}. This is their roll, made outside the conversation with a real random number generator. Use this result as rolled and do not reroll it.`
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
