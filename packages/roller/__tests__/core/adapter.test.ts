// The conformance adapter reports roll()'s own answer, field for field, so the
// suite sees what the roller does rather than what the spec wants.
import { describe, expect, test } from 'bun:test'
import { evaluate } from '../spec/adapter/evaluate'
import { roll } from '../../src/roll'
import { createReplayRandom } from '../../src/random'

describe('conformance adapter', () => {
  test("a string-faced roll's total is roll()'s, not a value the adapter fills in", () => {
    const response = evaluate({ id: 1, notation: '2d{a,b}', seedRolls: [2, 1] })
    const result = roll('2d{a,b}', { randomFn: createReplayRandom([2, 1]) })
    expect(response.total).toBe(result.total)
    expect(response.pool).toEqual(result.values)
    expect(response.pool).toEqual(['b', 'a'])
  })

  test('a numeric roll answers with its values and total', () => {
    const response = evaluate({ id: 2, notation: '3d6L+1', seedRolls: [4, 1, 6] })
    expect(response.pool).toEqual([4, 6])
    expect(response.total).toBe(11)
    expect(response.seeded).toBeUndefined()
  })

  test('invalid notation answers with the error roll() throws', () => {
    const response = evaluate({ id: 3, notation: '2d{a,b}+3' })
    expect(response.error).toMatch(/String faces have no total/)
    expect(response.pool).toBeUndefined()
  })
})
