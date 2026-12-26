import { SchemaError } from '../errors'
import type { NormalizedPoolDefinition, NormalizedRollDefinition } from '../normalizedTypes'
import type { IntegerOrInput, RemoteTableLookupOperation } from '../types'
import {
  detailsNeedsConditionalPool,
  detailsNeedsDiceTotal,
  emitDetailsInterface,
  emitDetailsObjectCode
} from './emitDetails'
import {
  buildInputType,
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
  toDiceConfig,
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

/** A numeric roll's total, read from the roller (the modifiers are in its notation). */
const totalExpr = 'log.total(r)'

/** Whether dice, in either form, are a table die of string faces, which has no total. */
function stringFaces(dice: NormalizedRollDefinition['dice']): boolean {
  if (dice === undefined) return false
  return toDiceConfig(dice).pool.faces?.some(face => typeof face === 'string') ?? false
}

/**
 * The total's type parameter: none for numbers, `null` when every roll is of
 * string faces, `number | null` when only some `when` branches are.
 */
function totalTypeParam(rollDef: NormalizedRollDefinition): string {
  const branches = [
    rollDef.dice,
    ...(rollDef.when ?? []).map(c => c.override.dice ?? rollDef.dice)
  ].filter(dice => dice !== undefined)
  const strings = branches.filter(stringFaces).length
  if (strings === 0) return ''
  return strings === branches.length ? ', null' : ', number | null'
}

/**
 * A dice notation template literal with the spec's postResolve adds written
 * after it (`\`4d{-1,0,1}\${signed(input?.modifier ?? 0)}\``), so the roll's
 * record holds them and its total is the roller's.
 */
function withPostResolve(
  dice: NonNullable<NormalizedRollDefinition['dice']>,
  diceCode: string,
  postResolve: NormalizedRollDefinition['postResolveModifiers'],
  inputs: NormalizedRollDefinition['inputs'],
  optional: boolean
): string {
  const adds = (postResolve ?? []).flatMap(op =>
    op.add === undefined ? [] : [integerOrInputCode(op.add, inputs, optional)]
  )
  if (adds.length === 0) return diceCode
  if (stringFaces(dice)) {
    throw new SchemaError(
      'postResolveModifiers add to a total, and dice with string faces have none (RDN 4.2)',
      'INVALID_SPEC'
    )
  }
  return `${diceCode.slice(0, -1)}\${signed(${adds.join(' + ')})}\``
}

function generateMultiPoolBody(rollDef: NormalizedRollDefinition): string[] {
  const { dicePools, resolve } = rollDef
  if (dicePools === undefined) return []

  const lines: string[] = []
  const poolNames = Object.keys(dicePools)

  const optional = inputAllOptional(rollDef.inputs)

  /** One pool as labelled notation: `1d12[Hope]`. */
  const poolNotation = (
    name: string,
    pool: NormalizedPoolDefinition,
    quantity: IntegerOrInput | undefined,
    what: string
  ): string => {
    if (pool.sides === undefined) {
      throw new SchemaError(`Custom faces are not supported in ${what}`, 'INVALID_SPEC')
    }
    const sides = integerOrInputCode(pool.sides, rollDef.inputs, optional)
    const qty =
      quantity !== undefined ? integerOrInputCode(quantity, rollDef.inputs, optional) : '1'
    return `${templateSlot(qty)}d${templateSlot(sides)}[${poolLabel(name)}]`
  }

  // Every pool is one notation, rolled once: the base pools added, each
  // conditional pool added or subtracted as written, so its record says which.
  // A modifier added after resolving follows the dice in parentheses, so it
  // joins no pool's record: each record holds its pool's dice alone, and the
  // expression holds the sum and the modifier.
  const base = poolNames.flatMap(name => {
    const dc = dicePools[name]
    return dc === undefined
      ? []
      : [
          poolNotation(
            name,
            dc.pool,
            dc.quantity ?? dc.pool.quantity,
            'multi-pool (dicePools) rolls'
          )
        ]
  })
  lines.push(`  const dice = { notation: \`${base.join('+')}\` }`)

  const detailsDef = rollDef.details
  const hasDetails = detailsDef !== undefined && Object.keys(detailsDef).length > 0
  const cpNamesNeeded = hasDetails ? detailsNeedsConditionalPool(detailsDef) : new Set<string>()
  const conditional = Object.entries(rollDef.conditionalPools ?? {})
  for (const [name, cp] of conditional) {
    const cond = conditionCodeFromCondition(cp.condition, optional)
    const sign = cp.arithmetic === 'add' ? '+' : '-'
    const written = poolNotation(name, cp.pool, cp.pool.quantity, 'conditional pools')
    lines.push(`  if (${cond}) dice.notation += \`${sign}${written}\``)
  }

  const postAdds = (rollDef.postResolveModifiers ?? []).flatMap(op =>
    op.add === undefined ? [] : [integerOrInputCode(op.add, rollDef.inputs, optional)]
  )
  const notation =
    postAdds.length > 0
      ? `\`(\${dice.notation})\${signed(${postAdds.join(' + ')})}\``
      : 'dice.notation'
  lines.push(`  const r = log.roll(${notation})`)
  lines.push(`  const rolls: RollRecord[] = r.rolls`)
  // Each pool's dice alone, found by its label: the comparison reads these
  lines.push(
    `  const diceOf = (label: string): number => r.rolls.filter(x => x.label === label).flatMap(x => x.rolls).reduce((s, v) => s + v, 0)`
  )
  for (const name of poolNames) {
    if (dicePools[name] === undefined) continue
    lines.push(`  const ${name}Total = diceOf('${poolLabel(name)}')`)
  }
  if (cpNamesNeeded.size > 0) {
    lines.push(`  const conditionalPoolTotals: Record<string, number> = {}`)
    for (const [name, cp] of conditional) {
      if (!cpNamesNeeded.has(name)) continue
      const cond = conditionCodeFromCondition(cp.condition, optional)
      lines.push(`  if (${cond}) conditionalPoolTotals['${name}'] = diceOf('${poolLabel(name)}')`)
    }
  }

  // The dice, signed, before any modifier: the records' applied totals
  const needsDiceTotal = hasDetails && detailsNeedsDiceTotal(detailsDef)
  const multiPoolHasPostResolve = hasEffectivePostResolveModifiers(rollDef.postResolveModifiers)
  const multiPoolDiceTotalAlias = multiPoolHasPostResolve ? 'diceTotal' : 'total'
  if (needsDiceTotal && multiPoolHasPostResolve) {
    lines.push(`  const diceTotal = r.rolls.reduce((s, x) => s + (x.appliedTotal ?? 0), 0)`)
  }
  lines.push(`  const total = ${totalExpr}`)

  // Build details object if declared
  const detailsPart = hasDetails ? ', details' : ''
  if (hasDetails) {
    lines.push(
      ...emitDetailsObjectCode(detailsDef, optional, '  ', multiPoolDiceTotalAlias, rollDef.inputs)
    )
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
    const overridePostResolve =
      rollCase.override.postResolveModifiers ?? rollDef.postResolveModifiers
    const diceCode = withPostResolve(
      overrideDice,
      buildDiceNotationCode(overrideDice, overrideMod, rollDef.inputs, optional),
      overridePostResolve,
      rollDef.inputs,
      optional
    )
    const needsPre = overrideRanges.some(
      r => r.poolCondition !== undefined && r.poolCondition.pool !== 'postModify'
    )
    const needsPost = overrideRanges.some(r => r.poolCondition?.pool === 'postModify')
    lines.push(`  if (${cond}) {`)
    lines.push(`    const r = log.roll(${diceCode})`)
    if (needsPre) lines.push(`    const preModify = r.rolls.flatMap(x => x.initialRolls)`)
    if (needsPost) lines.push(`    const postModify = r.rolls.flatMap(x => x.rolls)`)
    if (hasDetails && needsDiceTotal) {
      lines.push(`    const diceTotal = r.rolls.flatMap(x => x.rolls).reduce((a, b) => a + b, 0)`)
    }
    lines.push(`    const total = ${stringFaces(overrideDice) ? 'null' : totalExpr}`)
    if (hasDetails) {
      lines.push(
        ...emitDetailsObjectCode(detailsDef, optional, '    ', 'diceTotal', rollDef.inputs)
      )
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
  const defaultDiceCode = withPostResolve(
    rollDef.dice,
    buildDiceNotationCode(rollDef.dice, rollDef.modify ?? [], rollDef.inputs, optional),
    rollDef.postResolveModifiers,
    rollDef.inputs,
    optional
  )
  const defaultRanges = getOutcomeRanges(rollDef.outcome)
  const needsPre = defaultRanges.some(
    r => r.poolCondition !== undefined && r.poolCondition.pool !== 'postModify'
  )
  const needsPost = defaultRanges.some(r => r.poolCondition?.pool === 'postModify')

  lines.push(`  const r = log.roll(${defaultDiceCode})`)
  if (needsPre) lines.push(`  const preModify = r.rolls.flatMap(x => x.initialRolls)`)
  if (needsPost) lines.push(`  const postModify = r.rolls.flatMap(x => x.rolls)`)

  // Compute raw dice sum (sum of kept dice before arithmetic modifiers like plus/minus)
  if (needsDiceTotal) {
    lines.push(`  const diceTotal = r.rolls.flatMap(x => x.rolls).reduce((a, b) => a + b, 0)`)
  }

  // A table die of string faces has no total (RDN 4.2)
  lines.push(`  const total = ${stringFaces(rollDef.dice) ? 'null' : totalExpr}`)

  // Build details object if declared
  if (hasDetails) {
    lines.push(...emitDetailsObjectCode(detailsDef, optional, '  ', 'diceTotal', rollDef.inputs))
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

  const totalType = totalTypeParam(rollDef)
  const baseType = `GameRollResult<${prefixedResultName}, ${detailsTypeName}, RollRecord${totalType}>`
  const coreType = `GameRollCore<${prefixedResultName}, ${detailsTypeName}, RollRecord${totalType}>`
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
  // The body returns the plain result from several places; run it as a closure,
  // then attach every expression and draw its rolls logged (and announce what
  // it returned, as a saved roll is announced).
  parts.push(`  const log = gameRoll(options)`)
  parts.push(`  const base = ((): ${coreType} => {`)
  parts.push(...body.map(line => `  ${line}`))
  parts.push(`  })()`)
  const logged = 'expressions: log.expressions, draws: log.draws'
  if (announce === undefined) {
    parts.push(`  return { ...base, ${logged} }`)
  } else {
    const announceArgs = announceTakesInput(announce) ? 'base, input' : 'base'
    parts.push(`  return { ...base, ${logged}, ...${announceFunctionName(key)}(${announceArgs}) }`)
  }
  parts.push(`}`)
  parts.push(``)
  if (announce !== undefined) {
    parts.push(...emitAnnounceFunction(announce, rollDef, key, prefixedResultName, specName))
  }

  return parts
}
