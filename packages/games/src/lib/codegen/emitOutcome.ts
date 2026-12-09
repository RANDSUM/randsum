import type { NormalizedOutcome, NormalizedRollDefinition } from '../normalizedTypes'
import type { DegreeOfSuccessOperation, ResultMappingLeaf, TableRange } from '../types'
import { getOutcomeRanges, integerOrInputCode, quoteString } from './emitHelpers'

function generateDegreeLines(
  degrees: DegreeOfSuccessOperation,
  indent: string,
  rollsExpr: string,
  hasDetails: boolean,
  numeric: boolean
): string[] {
  const candidates: [string, number][] = []
  if (degrees.criticalSuccess !== undefined)
    candidates.push(['criticalSuccess', degrees.criticalSuccess])
  if (degrees.success !== undefined) candidates.push(['success', degrees.success])
  if (degrees.failure !== undefined) candidates.push(['failure', degrees.failure])
  if (degrees.criticalFailure !== undefined)
    candidates.push(['criticalFailure', degrees.criticalFailure])
  candidates.sort((a, b) => b[1] - a[1])

  const detailsPart = hasDetails ? ', details' : ''
  const resultExpr = (name: string): string => (numeric ? 'total' : quoteString(name))
  const ifLines = candidates
    .slice(0, -1)
    .map(
      ([name, threshold]) =>
        `${indent}if (total >= ${threshold}) return { total, result: ${resultExpr(name)}, rolls: ${rollsExpr}${detailsPart} }`
    )
  const last = candidates[candidates.length - 1]
  const defaultLine =
    last !== undefined
      ? `${indent}return { total, result: ${resultExpr(last[0])}, rolls: ${rollsExpr}${detailsPart} }`
      : `${indent}throw new SchemaError(\`No degree of success matches total \${total}\`, 'NO_TABLE_MATCH')`
  return [...ifLines, defaultLine]
}

export function buildRangeReturn(
  range: TableRange,
  indent: string,
  inputs: NormalizedRollDefinition['inputs'],
  optional: boolean,
  hasDetails: boolean,
  numeric = false
): string | null {
  const conditions: string[] = []
  const detailsPart = hasDetails ? ', details' : ''
  const resultExpr = numeric ? 'total' : quoteString(range.result)
  const ret = `{ total, result: ${resultExpr}, rolls: r.rolls${detailsPart} }`

  if (range.poolCondition !== undefined) {
    const pc = range.poolCondition
    const poolVar = pc.pool === 'postModify' ? 'postModify' : 'preModify'
    const opMap: Record<string, string> = {
      '=': '===',
      '>': '>',
      '>=': '>=',
      '<': '<',
      '<=': '<='
    }
    const op = opMap[pc.countWhere.operator] ?? '==='
    const val = integerOrInputCode(pc.countWhere.value, inputs, optional)
    const matchExpr = `${poolVar}.filter(v => v ${op} ${val}).length`

    if (pc.atLeast !== undefined) {
      const atLeast = integerOrInputCode(pc.atLeast, inputs, optional)
      conditions.push(`${matchExpr} >= ${atLeast}`)
    } else if (pc.atLeastRatio !== undefined) {
      conditions.push(
        `${poolVar}.length > 0 && ${matchExpr} / ${poolVar}.length >= ${pc.atLeastRatio}`
      )
    }
  }

  if (range.exact !== undefined) {
    conditions.push(`total === ${range.exact}`)
  } else if (range.min !== undefined && range.max !== undefined) {
    conditions.push(`total >= ${range.min} && total <= ${range.max}`)
  } else if (range.min !== undefined) {
    conditions.push(`total >= ${range.min}`)
  } else if (range.max !== undefined) {
    conditions.push(`total <= ${range.max}`)
  } else if (range.poolCondition === undefined) {
    return `${indent}return ${ret}`
  }

  if (conditions.length > 0) {
    return `${indent}if (${conditions.join(' && ')}) return ${ret}`
  }
  return null
}

export function generateOutcomeLines(
  outcome: NormalizedOutcome | undefined,
  indent: string,
  rollsExpr: string,
  inputs: NormalizedRollDefinition['inputs'],
  optional: boolean,
  hasDetails = false
): string[] {
  const detailsPart = hasDetails ? ', details' : ''

  if (outcome === undefined) {
    return [`${indent}return { total, result: total, rolls: ${rollsExpr}${detailsPart} }`]
  }

  const numeric = outcome.resultShape === 'numeric'

  if ('degreeOfSuccess' in outcome) {
    return generateDegreeLines(outcome.degreeOfSuccess, indent, rollsExpr, hasDetails, numeric)
  }

  const ranges = getOutcomeRanges(outcome)
  const lines: string[] = []
  for (const range of ranges) {
    const check = buildRangeReturn(range, indent, inputs, optional, hasDetails, numeric)
    if (check) lines.push(check)
  }
  lines.push(
    `${indent}throw new SchemaError(\`No table entry matches total \${total}\`, 'NO_TABLE_MATCH')`
  )
  return lines
}

export function resultMappingLeafTsType(leaf: ResultMappingLeaf): string {
  if ('expr' in leaf) return 'number'
  if ('$input' in leaf) return 'string'
  if ('$lookupResult' in leaf) return 'string'
  if ('$foundTable' in leaf) return 'Readonly<Record<string, unknown>>'
  return 'unknown'
}

export function resultMappingLeafExpr(
  leaf: ResultMappingLeaf,
  optional: boolean,
  asText = false
): string {
  if ('$lookupResult' in leaf) {
    const primary = `lookupResult.${leaf.$lookupResult}`
    if (leaf.fallback !== undefined) {
      return `${primary} ?? ${resultMappingLeafExpr(leaf.fallback, optional, true)}`
    }
    return `${primary} ?? ''`
  }
  if ('$foundTable' in leaf) {
    // A fallback for a text field reads the entry's text; a field of its own reads rows.
    const reader = asText ? 'tableText' : 'tablePath'
    return `${reader}(foundTable, ${JSON.stringify(leaf.$foundTable)})`
  }
  if ('$input' in leaf) {
    return optional ? `input?.${leaf.$input}` : `input.${leaf.$input}`
  }
  return 'total'
}
