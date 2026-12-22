import { describe, expect, test } from 'bun:test'
import fc from 'fast-check'
import { createSeededRandom } from '../../src/random'
import { roll } from '../../src/roll'
import { notation as asNotation } from '../../src/validate'

/** Whole pools, each valid notation by itself, across every kind of die. */
const pool = fc.oneof(
  fc
    .tuple(fc.integer({ min: 2, max: 6 }), fc.constantFrom(4, 6, 8, 10, 12, 20, 100))
    .chain(([quantity, sides]) =>
      fc.constantFrom('', 'L', 'H', '!', 'R{1}', 'C{>3}').map(mod => `${quantity}d${sides}${mod}`)
    ),
  fc.integer({ min: 1, max: 4 }).map(quantity => `${quantity}dF`),
  fc.integer({ min: 1, max: 4 }).map(quantity => `${quantity}DD6`),
  fc.integer({ min: 1, max: 4 }).map(quantity => `${quantity}z6`),
  fc.integer({ min: 1, max: 3 }).map(quantity => `${quantity}g6`),
  fc.constant('d%')
)

const signedPool = fc.record({ sign: fc.constantFrom<1 | -1>(1, -1), notation: pool })

describe('several pools in one string', () => {
  test('equal the same pools rolled one after another', () => {
    fc.assert(
      fc.property(
        pool,
        fc.array(signedPool, { minLength: 1, maxLength: 4 }),
        fc.integer(),
        (first, rest, seed) => {
          const combined = [
            first,
            ...rest.map(({ sign, notation }) => `${sign === 1 ? '+' : '-'}${notation}`)
          ].join('')
          const together = roll(asNotation(combined), { randomFn: createSeededRandom(seed) })

          const randomFn = createSeededRandom(seed)
          const apart = [{ sign: 1, notation: first }, ...rest].map(({ sign, notation }) => ({
            sign,
            result: roll(asNotation(notation), { randomFn })
          }))

          expect(together.rolls.map(record => record.rolls)).toEqual(
            apart.flatMap(({ result }) => result.rolls.map(record => record.rolls))
          )
          expect(together.total).toBe(
            apart.reduce((sum, { sign, result }) => sum + sign * result.total, 0)
          )
        }
      ),
      { numRuns: 1000 }
    )
  })
})
