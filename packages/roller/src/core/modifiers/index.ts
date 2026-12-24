// Every modifier the roller knows, one module per lexicon feature family. To add
// a modifier: release it in @randsum/notation-spec, regenerate the lexicon
// (`bun run --filter @randsum/roller lexicon`), then add its module here; the
// lexicon test fails until every feature the lexicon lists has one.
import type { Modifier, ModifierType } from '../ast'
import { cap, replace } from './clamp'
import { compound, explode, explodeOnce, explodeSequence, wild } from './explode'
import { drop, keep } from './filter'
import { reroll, unique } from './substitute'
import { count, failures, margin, sort } from './total'
import type { ModifierModule, ModifierOf, OptionText } from './types'
import type { ModifierOptions } from '../../notation/types'
import {
  integerDivideText,
  minusText,
  moduloText,
  multiplyText,
  multiplyTotalText,
  plusText
} from './arithmetic'
import { capText, replaceText } from './clamp'
import {
  compoundText,
  explodeLimitText,
  explodeOnceText,
  explodeSequenceText,
  explodeText,
  penetrateText,
  wildDieText
} from './explode'
import { dropText, keepText } from './filter'
import { rerollText, uniqueText } from './substitute'
import {
  countText,
  deductFailuresText,
  marginBelowText,
  sortText,
  subtractFailuresText
} from './total'

export { ARITHMETIC } from './arithmetic'
export type { ModifierModule, OptionText } from './types'

export const MODULES: readonly ModifierModule[] = [
  cap,
  replace,
  reroll,
  unique,
  explode,
  explodeOnce,
  compound,
  explodeSequence,
  wild,
  drop,
  keep,
  count,
  failures,
  margin,
  sort
] as readonly ModifierModule[]

const BY_TYPE: ReadonlyMap<ModifierType, ModifierModule> = new Map(
  MODULES.flatMap(module => module.types.map(type => [type, module] as const))
)

/** The module that runs a modifier. */
export function moduleOf<T extends ModifierType>(m: ModifierOf<T> | Modifier): ModifierModule {
  const module = BY_TYPE.get(m.type)
  if (module === undefined) throw new Error(`No module runs the "${m.type}" modifier`)
  return module
}

const BY_OPTION: ReadonlyMap<string, ModifierModule> = new Map(
  MODULES.flatMap(module => module.options.map(key => [key, module] as const))
)

/** The module that reads an options key, or undefined for arithmetic. */
export function moduleOfOption(key: string): ModifierModule | undefined {
  return BY_OPTION.get(key)
}

/**
 * How every options key reads as notation and as a description. A record keyed
 * by ModifierOptions, so a key without its wording is a type error.
 */
export const TEXT: {
  readonly [K in keyof ModifierOptions]-?: OptionText<NonNullable<ModifierOptions[K]>>
} = {
  cap: capText,
  replace: replaceText,
  reroll: rerollText,
  unique: uniqueText,
  explode: explodeText,
  explodeLimit: explodeLimitText,
  explodeOnce: explodeOnceText,
  compound: compoundText,
  penetrate: penetrateText,
  explodeSequence: explodeSequenceText,
  wildDie: wildDieText,
  drop: dropText,
  keep: keepText,
  count: countText,
  subtractFailures: subtractFailuresText,
  deductFailures: deductFailuresText,
  marginBelow: marginBelowText,
  sort: sortText,
  plus: plusText,
  minus: minusText,
  multiply: multiplyText,
  integerDivide: integerDivideText,
  modulo: moduloText,
  multiplyTotal: multiplyTotalText
}
