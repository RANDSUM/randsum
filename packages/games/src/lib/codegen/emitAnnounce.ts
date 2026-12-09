import { SchemaError } from '../errors'
import type { NormalizedRollDefinition } from '../normalizedTypes'
import type { AnnounceDefinition, AnnounceHeadline } from '../types'
import { escapeTemplate, quoteString } from './emitHelpers'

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

/**
 * The tail of a roll function with an announce block: the body above it has
 * filled `base`; this compares it with the target and returns it with its
 * headline and effects.
 */
export function emitAnnounceLines(announce: AnnounceDefinition, optional: boolean): string[] {
  const access = (name: string): string => (optional ? `input?.${name}` : `input.${name}`)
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
      `      return { ...base, headline: ${headlineCode(entry.headline)}, success, margin, effects: effectsOff ? {} : { ${effects} } }`
    )
    lines.push(`    }`)
  }
  lines.push(`  }`)
  return lines
}
