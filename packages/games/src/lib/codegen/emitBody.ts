import { SchemaError } from '../errors'
import type { NormalizedRollDefinition } from '../normalizedTypes'
import type { RemoteTableLookupOperation } from '../types'
import {
  detailsNeedsConditionalPool,
  detailsNeedsDiceTotal,
  emitDetailsInterface,
  emitDetailsObjectCode
} from './emitDetails'
import {
  buildInputType,
  buildPostResolveTotalExpr,
  capitalize,
  collectResults,
  conditionCode,
  conditionCodeFromCondition,
  escapeTemplate,
  generateValidationLines,
  getOutcomeRanges,
  getSingleInputOverload,
  hasEffectivePostResolveModifiers,
  inputAllOptional,
  integerOrInputCode,
  quoteString,
  toPascalCase
} from './emitHelpers'
import {
  announceFunctionName,
  announceTakesInput,
  announceTsType,
  emitAnnounceFunction,
  validateAnnounce
} from './emitAnnounce'
import { buildDiceNotationCode, templateSlot } from './emitModifiers'
import { generateOutcomeLines, resultMappingLeafExpr, resultMappingLeafTsType } from './emitOutcome'

/** A pool's name as the label on its roll record: `hope` → `Hope`, `extraDie` → `Extra die`. */
function poolLabel(name: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
  return (words.charAt(0).toUpperCase() + words.slice(1)).replace(/['\\]/g, '\\$&')
}

function generateMultiPoolBody(rollDef: NormalizedRollDefinition): string[] {
  const { dicePools, resolve } = rollDef
  if (dicePools === undefined) return []

  const lines: string[] = []
  const poolNames = Object.keys(dicePools)

  const optional = inputAllOptional(rollDef.inputs)

  // Emit one executeRoll per pool
  for (const poolName of poolNames) {
    const dc = dicePools[poolName]
    if (dc === undefined) continue
    const pool = dc.pool
    if (pool.sides === undefined) {
      throw new SchemaError(
        'Custom faces are not supported in multi-pool (dicePools) rolls',
        'INVALID_SPEC'
      )
    }
    const sides = integerOrInputCode(pool.sides, rollDef.inputs, optional)
    const quantitySource = dc.quantity ?? pool.quantity
    const qty =
      quantitySource !== undefined
        ? integerOrInputCode(quantitySource, rollDef.inputs, optional)
        : '1'
    lines.push(
      `  const ${poolName}Result = executeRoll(\`${templateSlot(qty)}d${templateSlot(sides)}[${poolLabel(poolName)}]\`, rollConfig(options))`
    )
    lines.push(
      `  const ${poolName}Total = ${poolName}Result.rolls.flatMap(r => r.rolls).reduce((s, v) => s + v, 0)`
    )
  }

  lines.push(
    `  const rolls: RollRecord[] = [${poolNames.map(n => `...${n}Result.rolls`).join(', ')}]`
  )
  const hasMutableTotal =
    (rollDef.conditionalPools !== undefined && Object.keys(rollDef.conditionalPools).length > 0) ||
    hasEffectivePostResolveModifiers(rollDef.postResolveModifiers)

  if (hasMutableTotal) {
    lines.push(`  const acc = { total: ${poolNames.map(n => `${n}Total`).join(' + ')} }`)
  } else {
    lines.push(`  const total = ${poolNames.map(n => `${n}Total`).join(' + ')}`)
  }

  // Emit conditional pools (track totals by name for $conditionalPool details refs)
  const detailsDef = rollDef.details
  const hasDetails = detailsDef !== undefined && Object.keys(detailsDef).length > 0
  const cpNamesNeeded = hasDetails ? detailsNeedsConditionalPool(detailsDef) : new Set<string>()

  if (rollDef.conditionalPools !== undefined && Object.keys(rollDef.conditionalPools).length > 0) {
    if (cpNamesNeeded.size > 0) {
      lines.push(`  const conditionalPoolTotals: Record<string, number> = {}`)
    }
    for (const [name, cp] of Object.entries(rollDef.conditionalPools)) {
      const cond = conditionCodeFromCondition(cp.condition, optional)
      const cpPool = cp.pool
      if (cpPool.sides === undefined) {
        throw new SchemaError('Custom faces are not supported in conditional pools', 'INVALID_SPEC')
      }
      const cpSides = integerOrInputCode(cpPool.sides, rollDef.inputs, optional)
      const cpQty =
        cpPool.quantity !== undefined
          ? integerOrInputCode(cpPool.quantity, rollDef.inputs, optional)
          : '1'
      const sign = cp.arithmetic === 'add' ? '+=' : '-='
      lines.push(`  if (${cond}) {`)
      lines.push(
        `    const cpResult = executeRoll(\`${templateSlot(cpQty)}d${templateSlot(cpSides)}[${poolLabel(name)}]\`, rollConfig(options))`
      )
      lines.push(
        `    const cpTotal = cpResult.rolls.flatMap(r => r.rolls).reduce((s, v) => s + v, 0)`
      )
      if (cpNamesNeeded.has(name)) {
        lines.push(`    conditionalPoolTotals['${name}'] = cpTotal`)
      }
      lines.push(`    acc.total ${sign} cpTotal`)
      lines.push(`    rolls.push(...cpResult.rolls)`)
      lines.push(`  }`)
    }
  }

  // Capture diceTotal for details (sum of base pools, before postResolve)
  const needsDiceTotal = hasDetails && detailsNeedsDiceTotal(detailsDef)
  const multiPoolHasPostResolve = hasEffectivePostResolveModifiers(rollDef.postResolveModifiers)
  const multiPoolDiceTotalAlias = multiPoolHasPostResolve ? 'diceTotal' : 'total'
  if (needsDiceTotal && multiPoolHasPostResolve) {
    lines.push(`  const diceTotal = acc.total`)
  }

  // Emit postResolveModifiers for multi-pool
  if (rollDef.postResolveModifiers !== undefined && rollDef.postResolveModifiers.length > 0) {
    for (const op of rollDef.postResolveModifiers) {
      if (op.add !== undefined) {
        lines.push(`  acc.total += ${integerOrInputCode(op.add, rollDef.inputs, optional)}`)
      }
    }
  }

  // Extract final total from accumulator before use
  if (hasMutableTotal) {
    lines.push(`  const total = acc.total`)
  }

  // Build details object if declared
  const detailsPart = hasDetails ? ', details' : ''
  if (hasDetails) {
    lines.push(...emitDetailsObjectCode(detailsDef, optional, '  ', multiPoolDiceTotalAlias))
  }

  // Emit comparison logic
  if (
    typeof resolve === 'object' &&
    ('comparePoolHighest' in resolve || 'comparePoolSum' in resolve)
  ) {
    const op = 'comparePoolHighest' in resolve ? resolve.comparePoolHighest : resolve.comparePoolSum
    const [keyA, keyB] = op.pools
    const tiesReturn =
      op.ties !== undefined
        ? `{ total, result: ${quoteString(op.ties)}, rolls${detailsPart} }`
        : `{ total, result: ${quoteString(`${keyA}=${keyB}`)}, rolls${detailsPart} }`
    const aWinsReturn = `{ total, result: ${quoteString(op.outcomes[keyA] ?? keyA)}, rolls${detailsPart} }`
    const bWinsReturn = `{ total, result: ${quoteString(op.outcomes[keyB] ?? keyB)}, rolls${detailsPart} }`

    lines.push(`  if (${keyA}Total === ${keyB}Total) return ${tiesReturn}`)
    lines.push(`  if (${keyA}Total > ${keyB}Total) return ${aWinsReturn}`)
    lines.push(`  return ${bWinsReturn}`)
  } else {
    lines.push(`  return { total, result: String(total), rolls${detailsPart} }`)
  }

  return lines
}

function generateFunctionBody(
  rollDef: NormalizedRollDefinition,
  optional: boolean,
  specName: string,
  resultName: string
): string[] {
  const validationLines = generateValidationLines(rollDef, optional, '  ', specName)

  // Delegate multi-pool rolls to dedicated generator
  if (rollDef.dicePools !== undefined) {
    return [...validationLines, ...generateMultiPoolBody(rollDef)]
  }

  const lines: string[] = [...validationLines]

  const detailsDef = rollDef.details
  const hasDetails = detailsDef !== undefined && Object.keys(detailsDef).length > 0
  const needsDiceTotal = hasDetails && detailsNeedsDiceTotal(detailsDef)

  for (const rollCase of rollDef.when ?? []) {
    const cond = conditionCode(rollCase, optional)
    const overrideDice = rollCase.override.dice ?? rollDef.dice
    const overrideMod = rollCase.override.modify ?? rollDef.modify ?? []
    const overrideOutcome = rollCase.override.outcome ?? rollDef.outcome
    const overrideRanges = getOutcomeRanges(overrideOutcome)
    if (overrideDice === undefined) {
      throw new SchemaError('when branch has no dice and no override.dice', 'INVALID_SPEC')
    }
    const diceCode = buildDiceNotationCode(overrideDice, overrideMod, rollDef.inputs, optional)
    const needsPre = overrideRanges.some(
      r => r.poolCondition !== undefined && r.poolCondition.pool !== 'postModify'
    )
    const needsPost = overrideRanges.some(r => r.poolCondition?.pool === 'postModify')

    const overridePostResolve =
      rollCase.override.postResolveModifiers ?? rollDef.postResolveModifiers
    const overrideTotalExpr = buildPostResolveTotalExpr(
      overridePostResolve,
      rollDef.inputs,
      optional
    )
    lines.push(`  if (${cond}) {`)
    lines.push(`    const r = executeRoll(${diceCode}, rollConfig(options))`)
    if (needsPre) lines.push(`    const preModify = r.rolls.flatMap(x => x.initialRolls)`)
    if (needsPost) lines.push(`    const postModify = r.rolls.flatMap(x => x.rolls)`)
    if (hasDetails && needsDiceTotal) {
      lines.push(`    const diceTotal = r.rolls.flatMap(x => x.rolls).reduce((a, b) => a + b, 0)`)
    }
    lines.push(`    const total = ${overrideTotalExpr}`)
    if (hasDetails) {
      lines.push(...emitDetailsObjectCode(detailsDef, optional, '    ', 'diceTotal'))
    }
    lines.push(
      ...generateOutcomeLines(
        overrideOutcome,
        '    ',
        'r.rolls',
        rollDef.inputs,
        optional,
        hasDetails
      )
    )
    lines.push(`  }`)
  }

  if (rollDef.dice === undefined) {
    throw new SchemaError('rollDef.dice is required for single-pool roll', 'INVALID_SPEC')
  }
  const defaultDiceCode = buildDiceNotationCode(
    rollDef.dice,
    rollDef.modify ?? [],
    rollDef.inputs,
    optional
  )
  const defaultRanges = getOutcomeRanges(rollDef.outcome)
  const needsPre = defaultRanges.some(
    r => r.poolCondition !== undefined && r.poolCondition.pool !== 'postModify'
  )
  const needsPost = defaultRanges.some(r => r.poolCondition?.pool === 'postModify')

  const totalExpr = buildPostResolveTotalExpr(
    rollDef.postResolveModifiers,
    rollDef.inputs,
    optional
  )
  lines.push(`  const r = executeRoll(${defaultDiceCode}, rollConfig(options))`)
  if (needsPre) lines.push(`  const preModify = r.rolls.flatMap(x => x.initialRolls)`)
  if (needsPost) lines.push(`  const postModify = r.rolls.flatMap(x => x.rolls)`)

  // Compute raw dice sum (sum of kept dice before arithmetic modifiers like plus/minus)
  if (needsDiceTotal) {
    lines.push(`  const diceTotal = r.rolls.flatMap(x => x.rolls).reduce((a, b) => a + b, 0)`)
  }

  lines.push(`  const total = ${totalExpr}`)

  // Build details object if declared
  if (hasDetails) {
    lines.push(...emitDetailsObjectCode(detailsDef, optional, '  ', 'diceTotal'))
  }

  // faces resolve: the result is the rolled face label (a "table die"), read from roller's
  // customResults rather than mapped through outcome ranges.
  if (rollDef.resolve === 'faces') {
    const detailsPart = hasDetails ? ', details' : ''
    lines.push(`  const faceResult = r.rolls[0]?.customResults?.[0]`)
    lines.push(
      `  if (faceResult === undefined) throw new SchemaError('faces resolve produced no result', 'NO_TABLE_MATCH')`
    )
    lines.push(
      `  return { total, result: faceResult as ${resultName}, rolls: r.rolls${detailsPart} }`
    )
    return lines
  }

  // Remote table lookup replaces outcome lines with a find+lookupByRange call
  if (typeof rollDef.resolve === 'object' && 'remoteTableLookup' in rollDef.resolve) {
    const rtl = rollDef.resolve.remoteTableLookup
    const { find, tableField } = rtl
    const keyAccessor = optional ? `input?.${find.input}` : `input.${find.input}`
    const tablesAccessor = optional ? 'input?.tables' : 'input.tables'
    lines.push(
      `  const found = findRemoteTable(${tablesAccessor}, ${JSON.stringify(find.field)}, ${keyAccessor}, ${JSON.stringify(tableField)})`
    )
    // Emit error message — custom template or default
    if (find.errorMessage !== undefined) {
      // escapeTemplate neutralizes backslashes, backticks, and stray `${`. The literal
      // `${value}` placeholder is escaped to `\${value}` by that pass, so we match the escaped
      // form when substituting in the real key accessor.
      const escaped = escapeTemplate(find.errorMessage)
      const template = escaped.replace('\\${value}', `\${${keyAccessor}}`)
      lines.push(`  if (!found) throw new SchemaError(\`${template}\`, 'NO_TABLE_MATCH')`)
    } else {
      lines.push(
        `  if (!found) throw new SchemaError(\`No table found: \${${keyAccessor}}\`, 'NO_TABLE_MATCH')`
      )
    }
    lines.push(`  const foundTable = found.entry`)
    lines.push(`  const lookupResult = lookupByRange(found.rows, total)`)
    // Always has resultMapping
    const mappingFields = Object.entries(rtl.resultMapping)
      .map(([fieldName, leaf]) => `    ${fieldName}: ${resultMappingLeafExpr(leaf, optional)}`)
      .join(',\n')
    const detailsPart = hasDetails ? ', details' : ''
    lines.push(`  return { total, result: {\n${mappingFields}\n  }, rolls: r.rolls${detailsPart} }`)
  } else {
    lines.push(
      ...generateOutcomeLines(
        rollDef.outcome,
        '  ',
        'r.rolls',
        rollDef.inputs,
        optional,
        hasDetails
      )
    )
  }

  return lines
}

export function generateRollParts(
  key: string,
  rollDef: NormalizedRollDefinition,
  specName: string,
  shortcode: string
): string[] {
  const Key = capitalize(key)
  const PascalShortcode = toPascalCase(shortcode)
  const prefixedResultName = `${PascalShortcode}${Key}Result`
  const results = collectResults(rollDef)
  const optional = inputAllOptional(rollDef.inputs)
  // A remoteTableLookup roll reads the caller's tables, so it always takes an
  // input object that carries them.
  const isRemote = typeof rollDef.resolve === 'object' && 'remoteTableLookup' in rollDef.resolve
  const inputType = isRemote
    ? `${buildInputType(rollDef.inputs)} & { readonly tables: readonly RemoteTable[] }`
    : buildInputType(rollDef.inputs)
  const overload = isRemote ? undefined : getSingleInputOverload(rollDef)

  const parts: string[] = []

  switch (results.kind) {
    case 'result-mapping': {
      // Emit an interface for the resultMapping shape
      const rtl = (rollDef.resolve as { readonly remoteTableLookup: RemoteTableLookupOperation })
        .remoteTableLookup
      const mapping = rtl.resultMapping
      parts.push(`export interface ${prefixedResultName} {`)
      for (const fieldName of Object.keys(mapping)) {
        const leaf = mapping[fieldName]
        if (leaf === undefined) continue
        const fieldType = resultMappingLeafTsType(leaf)
        parts.push(`  readonly ${fieldName}: ${fieldType}`)
      }
      parts.push(`}`)
      break
    }
    case 'opaque':
      parts.push(`export type ${prefixedResultName} = string`)
      break
    case 'numeric':
      parts.push(`export type ${prefixedResultName} = number`)
      break
    case 'union': {
      const resultUnion = results.values.map(r => quoteString(r)).join(' | ')
      parts.push(`export type ${prefixedResultName} = ${resultUnion}`)
      break
    }
  }
  parts.push(``)

  const detailsDef = rollDef.details
  const hasDetails = detailsDef !== undefined && Object.keys(detailsDef).length > 0
  const prefixedDetailsName = hasDetails ? `${PascalShortcode}${Key}Details` : undefined
  const detailsTypeName = prefixedDetailsName ?? 'undefined'

  if (hasDetails && prefixedDetailsName !== undefined) {
    parts.push(...emitDetailsInterface(prefixedDetailsName, detailsDef, rollDef.inputs))
    parts.push(``)
  }

  const baseType = `GameRollResult<${prefixedResultName}, ${detailsTypeName}, RollRecord>`
  const announce = rollDef.announce
  validateAnnounce(rollDef, results.kind === 'union' ? results.values : undefined, specName)
  const returnType = announce === undefined ? baseType : `${baseType} & ${announceTsType(announce)}`
  const opts = 'options?: GameRollOptions'

  if (overload) {
    const { fieldName, tsType, baseType: scalarType, fieldOptional } = overload
    const nakedOpt = fieldOptional ? '?' : ''
    const objOpt = optional ? '?' : ''
    // Overload 1: naked scalar
    parts.push(`export function ${key}(${fieldName}${nakedOpt}: ${tsType}, ${opts}): ${returnType}`)
    // Overload 2: object form
    parts.push(`export function ${key}(input${objOpt}: ${inputType}, ${opts}): ${returnType}`)
    // Implementation signature
    const rawOpt = optional ? '?' : ''
    parts.push(
      `export function ${key}(rawInput${rawOpt}: ${tsType} | ${inputType}, ${opts}): ${returnType} {`
    )
    // Normalization: coerce naked scalar into object so function body is unchanged
    const fallback = optional ? ' ?? {}' : ''
    parts.push(
      `  const input: ${inputType} = typeof rawInput === '${scalarType}' ? { ${fieldName}: rawInput } : rawInput${fallback}`
    )
  } else {
    const param = optional ? `input?: ${inputType}` : `input: ${inputType}`
    parts.push(`export function ${key}(${param}, ${opts}): ${returnType} {`)
  }

  // Untyped callers can pass a bare value where an object is expected (root-rpg's
  // roll(2)); reading fields off it would silently fall back to defaults.
  const notObject = `typeof input !== 'object' || input === null`
  const objectCheck = optional && !overload ? `input !== undefined && (${notObject})` : notObject
  const accepted = overload ? `a ${overload.baseType} or an input object` : 'an input object'
  const objectMessage = JSON.stringify(`${specName} roll() takes ${accepted}, received: `)
  parts.push(
    `  if (${objectCheck}) throw new SchemaError(${objectMessage} + String(input), 'INVALID_INPUT_TYPE')`
  )

  const body = generateFunctionBody(rollDef, optional, specName, prefixedResultName)
  if (announce === undefined) {
    parts.push(...body)
  } else {
    // The body returns the plain result from several places; run it as a closure
    // and announce what it returned, as a saved roll is announced.
    parts.push(`  const base = ((): ${baseType} => {`)
    parts.push(...body.map(line => `  ${line}`))
    parts.push(`  })()`)
    const announceArgs = announceTakesInput(announce) ? 'base, input' : 'base'
    parts.push(`  return { ...base, ...${announceFunctionName(key)}(${announceArgs}) }`)
  }
  parts.push(`}`)
  parts.push(``)
  if (announce !== undefined) {
    parts.push(...emitAnnounceFunction(announce, rollDef, key, prefixedResultName, specName))
  }

  return parts
}
