import type { NotationSchema } from '../schema'
import type { ModifierOptions } from '../types'
import { capSchema } from './cap'
import { compoundSchema } from './compound'
import { countSchema } from './count'
import { deductFailuresSchema } from './deductFailures'
import { dropSchema } from './drop'
import { explodeSchema } from './explode'
import { explodeLimitSchema } from './explodeLimit'
import { explodeOnceSchema } from './explodeOnce'
import { explodeSequenceSchema } from './explodeSequence'
import { integerDivideSchema } from './integerDivide'
import { keepSchema } from './keep'
import { marginBelowSchema } from './marginBelow'
import { minusSchema } from './minus'
import { moduloSchema } from './modulo'
import { multiplySchema } from './multiply'
import { multiplyTotalSchema } from './multiplyTotal'
import { penetrateSchema } from './penetrate'
import { plusSchema } from './plus'
import { replaceSchema } from './replace'
import { rerollSchema } from './reroll'
import { sortSchema } from './sort'
import { subtractFailuresSchema } from './subtractFailures'
import { uniqueSchema } from './unique'
import { wildDieSchema } from './wildDie'

/**
 * The one modifier list: every modifier's notation schema, sorted by `priority`
 * (lower runs first). The lexer's token specs, notation rendering and
 * description, and RANDSUM_MODIFIERS (which maps each schema to its behavior)
 * all derive their order from it, so no list is ordered by hand. The record is
 * keyed by option name, so a modifier added to ModifierOptions without a schema
 * is a type error.
 *
 * Schema-only: no behavior code, so the tokenize bundle can import it.
 */
export const MODIFIER_SCHEMAS: readonly NotationSchema[] = Object.values({
  cap: capSchema,
  compound: compoundSchema,
  count: countSchema,
  deductFailures: deductFailuresSchema,
  drop: dropSchema,
  explode: explodeSchema,
  explodeLimit: explodeLimitSchema,
  explodeOnce: explodeOnceSchema,
  explodeSequence: explodeSequenceSchema,
  integerDivide: integerDivideSchema,
  keep: keepSchema,
  marginBelow: marginBelowSchema,
  minus: minusSchema,
  modulo: moduloSchema,
  multiply: multiplySchema,
  multiplyTotal: multiplyTotalSchema,
  penetrate: penetrateSchema,
  plus: plusSchema,
  replace: replaceSchema,
  reroll: rerollSchema,
  sort: sortSchema,
  subtractFailures: subtractFailuresSchema,
  unique: uniqueSchema,
  wildDie: wildDieSchema
} satisfies Record<keyof ModifierOptions, NotationSchema>).sort((a, b) => a.priority - b.priority)

const SCHEMAS_BY_NAME: ReadonlyMap<string, NotationSchema> = new Map(
  MODIFIER_SCHEMAS.map(schema => [schema.name, schema])
)

/** Total-channel modifiers, and Sort (presentation): they run once the pool is final. */
const AFTER_POOL: ReadonlySet<string> = new Set(['Scale', 'Reinterpret', 'Order'])

/**
 * The modifiers an options object sets, in the order they run (RDN 6.3): the
 * object's own key order, which a parsed notation fills left to right. Pool
 * modifiers run first, in that order, then the total modifiers and Sort, in that
 * order, so moving a total modifier past a pool modifier never changes a roll.
 * `priority` orders the lexer's matchers, never execution.
 */
export function modifiersInOrder(modifiers: ModifierOptions): readonly NotationSchema[] {
  const set = Object.keys(modifiers).flatMap(name => {
    const schema = SCHEMAS_BY_NAME.get(name)
    return schema !== undefined && modifiers[name as keyof ModifierOptions] !== undefined
      ? [schema]
      : []
  })
  return [
    ...set.filter(schema => !AFTER_POOL.has(schema.category)),
    ...set.filter(schema => AFTER_POOL.has(schema.category))
  ]
}
