import { SchemaError } from '../errors'
import type { NormalizedDiceConfig, NormalizedRollDefinition } from '../normalizedTypes'
import type { InputDeclaration, ModifyOperation } from '../types'
import { integerOrInputCode, toDiceConfig } from './emitHelpers'

/** Code for one value inside a template literal: a literal number, or an input's expression. */
export function templateSlot(code: string): string {
  return /^-?\d+$/.test(code) ? code : `\${${code}}`
}

/**
 * The spec's modify operations as RDN notation after the die (`C{<2,>5}K1+3`),
 * in the order RDN runs them: Cap before Keep, the sum of every add last. An
 * added value can be negative, so it goes through `signed()` (`+3`, `-2`).
 */
function modifiersNotation(
  modify: readonly ModifyOperation[],
  inputs: NormalizedRollDefinition['inputs'],
  optional: boolean
): string {
  const parts: string[] = []
  for (const op of modify) {
    if (op.cap !== undefined) {
      const bounds = [
        ...(op.cap.min === undefined
          ? []
          : [`<${templateSlot(integerOrInputCode(op.cap.min, inputs, optional))}`]),
        ...(op.cap.max === undefined
          ? []
          : [`>${templateSlot(integerOrInputCode(op.cap.max, inputs, optional))}`])
      ]
      parts.push(`C{${bounds.join(',')}}`)
    }
    if (op.keepHighest !== undefined) {
      parts.push(`K${templateSlot(integerOrInputCode(op.keepHighest, inputs, optional))}`)
    }
    if (op.keepLowest !== undefined) {
      parts.push(`KL${templateSlot(integerOrInputCode(op.keepLowest, inputs, optional))}`)
    }
  }
  const adds = modify.flatMap(op =>
    op.add === undefined ? [] : [integerOrInputCode(op.add, inputs, optional)]
  )
  if (adds.length > 0) parts.push(`\${signed(${adds.join(' + ')})}`)
  return parts.join('')
}

/** Code for the notation a spec's dice and modify operations roll, as a template literal. */
export function buildDiceNotationCode(
  dice: NormalizedDiceConfig | readonly NormalizedDiceConfig[],
  modify: readonly ModifyOperation[] | undefined,
  inputs: Readonly<Record<string, InputDeclaration>> | undefined,
  optional: boolean
): string {
  // The meta-schema accepts markDice/keepMarked, but codegen has no emitter for
  // them; silently dropping them would roll without the filter the spec asked for.
  if (modify?.some(op => op.markDice !== undefined || op.keepMarked !== undefined)) {
    throw new SchemaError(
      'markDice and keepMarked are not supported by codegen yet; use keepHighest, keepLowest or a countMatching resolve',
      'INVALID_SPEC'
    )
  }

  const dc = toDiceConfig(dice)
  const pool = dc.pool
  const quantitySource = dc.quantity ?? pool.quantity
  const qty =
    quantitySource !== undefined ? integerOrInputCode(quantitySource, inputs, optional) : '1'

  // Custom-faces pool: `<qty>d{f1,f2,...}`. Numeric faces sum/compare as their
  // values; string faces resolve to labels.
  if (pool.faces !== undefined) {
    if (modify && modify.length > 0) {
      throw new SchemaError(
        'Dice modifiers are not supported on custom-faces pools',
        'INVALID_SPEC'
      )
    }
    return `\`\${${qty}}d{${pool.faces.join(',')}}\``
  }

  if (pool.sides === undefined) {
    throw new SchemaError('Pool must define either "sides" or "faces"', 'INVALID_SPEC')
  }
  const sides =
    typeof pool.sides === 'number'
      ? String(pool.sides)
      : integerOrInputCode(pool.sides, inputs, optional)
  const modifiers = modify && modify.length > 0 ? modifiersNotation(modify, inputs, optional) : ''
  return `\`${templateSlot(qty)}d${templateSlot(sides)}${modifiers}\``
}
