import { SchemaError } from '../errors'
import type { NormalizedRollDefinition } from '../normalizedTypes'
import type { AnnounceDefinition, AnnounceHeadline, InputDeclaration } from '../types'
import { escapeTemplate, generateValidationLines, quoteString } from './emitHelpers'

/** Every resource any result's effects name, sorted, for the effects type. */
export function announceEffectKeys(announce: AnnounceDefinition): readonly string[] {
  const keys = new Set<string>()
  for (const r of Object.values(announce.results)) {
    for (const k of Object.keys(r.effects ?? {})) keys.add(k)
  }
  return [...keys].sort()
}

export function announceTsType(announce: AnnounceDefinition): string {
  const keys = announceEffectKeys(announce)
  const union = keys.length > 0 ? keys.map(quoteString).join(' | ') : 'never'
  return `GameRollAnnouncement<${union}>`
}

/**
 * Check an announce block against its roll: every result it can return is
 * announced and nothing else is, and the inputs it reads exist with the right types.
 */
export function validateAnnounce(
  rollDef: NormalizedRollDefinition,
  results: readonly string[] | undefined,
  specName: string
): void {
  const announce = rollDef.announce
  if (announce === undefined) return
  const fail = (message: string): never => {
    throw new SchemaError(`${specName}: announce ${message}`, 'INVALID_SPEC')
  }
  if (results === undefined) fail('needs a roll whose results are a fixed set of names')
  const known = new Set(results)
  for (const key of Object.keys(announce.results)) {
    if (!known.has(key)) fail(`names "${key}", which the roll never returns`)
  }
  for (const result of results ?? []) {
    if (announce.results[result] === undefined) fail(`is missing the result "${result}"`)
  }
  const inputType = (name: string): string | undefined => rollDef.inputs?.[name]?.type
  if (announce.target !== undefined && inputType(announce.target.input) !== 'integer') {
    fail(`target "${announce.target.input}" must be an integer input`)
  }
  if (announce.effectsOff !== undefined && inputType(announce.effectsOff.input) !== 'boolean') {
    fail(`effectsOff "${announce.effectsOff.input}" must be a boolean input`)
  }
}

/** A headline template as a TS template literal over `base.total`. */
function templateCode(text: string): string {
  return '`' + escapeTemplate(text).replace(/\\\$\{total\}/g, '${base.total}') + '`'
}

function headlineCode(headline: AnnounceHeadline): string {
  if (typeof headline === 'string') return templateCode(headline)
  const success = headline.success !== undefined ? templateCode(headline.success) : undefined
  const failure = headline.failure !== undefined ? templateCode(headline.failure) : undefined
  const fallback = templateCode(headline.default)
  if (success === undefined && failure === undefined) return fallback
  return `success === true ? ${success ?? fallback} : success === false ? ${failure ?? fallback} : ${fallback}`
}

/** The name of the function that announces a saved roll of `key`: `announce`, or `announceAction`. */
export function announceFunctionName(key: string): string {
  return key === 'roll' ? 'announce' : `announce${key.charAt(0).toUpperCase()}${key.slice(1)}`
}

/** Whether an announce block reads any input: a target or an effectsOff switch. */
export function announceTakesInput(announce: AnnounceDefinition): boolean {
  return announce.target !== undefined || announce.effectsOff !== undefined
}

/** The inputs an announce block reads, each optional: a saved roll may have had none. */
function announceInputs(
  announce: AnnounceDefinition,
  rollDef: NormalizedRollDefinition
): Readonly<Record<string, InputDeclaration>> {
  const names = [announce.target?.input, announce.effectsOff?.input].filter(
    (name): name is string => name !== undefined
  )
  const picked: Record<string, InputDeclaration> = {}
  for (const name of names) {
    const decl = rollDef.inputs?.[name]
    if (decl !== undefined) picked[name] = { ...decl, optional: true }
  }
  return picked
}

/**
 * A function that announces a roll made earlier, from the total and result it
 * stored: the same headline, success, margin and effects the roll returned, so
 * an app can show a saved roll again without rebuilding them.
 */
export function emitAnnounceFunction(
  announce: AnnounceDefinition,
  rollDef: NormalizedRollDefinition,
  key: string,
  resultTypeName: string,
  specName: string
): string[] {
  const inputs = announceInputs(announce, rollDef)
  const fields = Object.entries(inputs)
    .map(([name, decl]) => `${name}?: ${decl.type === 'integer' ? 'number' : decl.type}`)
    .join('; ')
  const name = announceFunctionName(key)
  const lines: string[] = []
  lines.push(
    `/** Announces a ${specName} roll made earlier from its stored \`total\` and \`result\`: the headline, success, margin and effects \`${key}()\` returned with it. */`
  )
  lines.push(`export function ${name}(`)
  const takesInput = announceTakesInput(announce)
  lines.push(
    `  base: { readonly total: number; readonly result: ${resultTypeName} }${takesInput ? ',' : ''}`
  )
  if (takesInput) lines.push(`  input?: { ${fields} }`)
  lines.push(`): ${announceTsType(announce)} {`)
  const badRoll = JSON.stringify(
    `${specName} ${name}() takes a roll's total and result, received: `
  )
  lines.push(
    `  if (typeof base !== 'object' || base === null || typeof base.total !== 'number' || !Number.isFinite(base.total))`
  )
  lines.push(`    throw new SchemaError(${badRoll} + String(base), 'INVALID_INPUT_TYPE')`)
  if (takesInput) {
    // Saved inputs come back from storage untyped: a bare number for the
    // target, or the string 'false' for a boolean, must fail, not misread.
    const badInput = JSON.stringify(`${specName} ${name}() takes an input object, received: `)
    lines.push(`  if (input !== undefined && (typeof input !== 'object' || input === null))`)
    lines.push(`    throw new SchemaError(${badInput} + String(input), 'INVALID_INPUT_TYPE')`)
    lines.push(...generateValidationLines({ ...rollDef, inputs }, true, '  ', specName))
    for (const [field, decl] of Object.entries(inputs)) {
      if (decl.type !== 'boolean') continue
      const badBoolean = JSON.stringify(`${specName} ${field} must be true or false, received: `)
      lines.push(
        `  if (input?.${field} !== undefined && typeof input.${field} !== 'boolean') throw new SchemaError(${badBoolean} + String(input.${field}), 'INVALID_INPUT_TYPE')`
      )
    }
  }
  // A saved result read back from storage is untyped; one the spec never names fails.
  const badResult = JSON.stringify(`${specName} ${name}() received an unknown result: `)
  const body = announceBody(announce)
  lines.push(...body.slice(0, -1))
  lines.push(`    default:`)
  lines.push(
    `      throw new SchemaError(${badResult} + String(base.result as unknown), 'INVALID_INPUT_TYPE')`
  )
  lines.push(`  }`)
  lines.push(`}`)
  lines.push(``)
  return lines
}

/**
 * The body of an announce function: `base` holds the roll's total and result;
 * this compares it with the target and returns its headline and effects.
 */
function announceBody(announce: AnnounceDefinition): string[] {
  const access = (name: string): string => `input?.${name}`
  const lines: string[] = []
  if (announce.target !== undefined) {
    const op = announce.target.operator
    lines.push(`  const target = ${access(announce.target.input)}`)
    lines.push(`  const met = target === undefined ? undefined : base.total ${op} target`)
    lines.push(`  const margin = target === undefined ? undefined : base.total - target`)
  } else {
    lines.push(`  const met = undefined`)
    lines.push(`  const margin = undefined`)
  }
  const off =
    announce.effectsOff !== undefined ? `${access(announce.effectsOff.input)} === true` : 'false'
  lines.push(`  const effectsOff = ${off}`)
  lines.push(`  switch (base.result) {`)
  for (const [result, entry] of Object.entries(announce.results)) {
    const effects = Object.entries(entry.effects ?? {})
      .map(([k, v]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : quoteString(k)}: ${String(v)}`)
      .join(', ')
    const successExpr =
      entry.alwaysSucceeds === true ? 'met === undefined ? undefined : true' : 'met'
    lines.push(`    case ${quoteString(result)}: {`)
    lines.push(`      const success = ${successExpr}`)
    lines.push(
      `      return { headline: ${headlineCode(entry.headline)}, success, margin, effects: effectsOff ? {} : { ${effects} } }`
    )
    lines.push(`    }`)
  }
  lines.push(`  }`)
  return lines
}
