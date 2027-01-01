import { describe, expect, test } from 'bun:test'
import { expectAccepted, expectRejected, expectSameRoll, rolled } from '../support'

describe('6.9 Modifier composition rules', () => {
  test('[6.9#1] [6.9#10] the rules apply within one die expression: 2d6S{3}+2d6S{3} is valid', () => {
    expectAccepted('2d6S{3}+2d6S{3}')
    expectAccepted('4d6K2+4d6kl2')
  })

  test('[6.9#2] pairs no rule names run as written', () => {
    expect(rolled('3d6R{1}!', [1, 5, 2, 6, 3]).pool).toEqual([6, 5, 2, 3])
    expect(rolled('3d6!R{1}', [1, 6, 2, 1, 4, 5]).pool).toEqual([4, 6, 2, 5])
  })

  test.each([
    '4d6+2L',
    '4d6*2!',
    '4d6+1sa',
    '5d10+2S{7}',
    '4d6-1C{>5}',
    '4d6//2U',
    '4d6%3K',
    '4d6**2R{1}'
  ])(
    '[6.9#24] [6.9#25] [2#27] [8.5#7] arithmetic comes after every other modifier: %s is rejected',
    n => expectRejected(n)
  )

  test('[6.9#26] Margin of Success may come before other modifiers, but not after arithmetic', () => {
    expectAccepted('4d6ms{10}L')
    expectAccepted('4d6ms10kh3')
    expectRejected('4d6+2ms{3}')
  })

  test('[6.9#27] a repeat, an annotation and a further die expression may follow arithmetic; Sort may not', () => {
    expectAccepted('4d6L+2x6')
    expectAccepted('2d6+3[fire]')
    expectAccepted('1d20+2d6L')
    expectRejected('4d6+2sa')
  })

  test('[6.9#28] a Margin of Success before a Count is rejected', () => {
    expectRejected('4d6ms{5}#{>3}')
    expectRejected('4d6ms{5}S{3}')
  })

  test('[6.9#8] arithmetic after a Count acts on the count: 5d10S{7}+2', () => {
    expect(rolled('5d10S{7}+2', [8, 3, 10, 7, 2]).total).toBe(5)
    expect(rolled('5d10S{7}ms{1}', [8, 3, 10, 7, 2]).total).toBe(2)
  })

  test.each(['5d10S{7}F{3}', '5d10#{>7}S{3}', '5d10F{3}#{1}', '5d10#{1}#{2}'])(
    '[6.9#29] one Count-family modifier per die expression: %s is rejected',
    n => expectRejected(n)
  )

  test('[6.9#11] Wild Die is not written after a Drop or Keep', () => {
    expectRejected('5d6LW')
    expectRejected('5d6HW')
    expectRejected('5d6K3W')
    expectRejected('5d6D{1}W')
    expectAccepted('5d6WL')
  })

  test('[6.9#12] Keep highest and Keep lowest do not share a die expression', () => {
    expectRejected('4d6K2kl')
  })

  test('[6.9#35] [6.9#14] explosions do not consume their trigger: 2d6!L!! on [6, 1] with [3, 4] gives [10, 3]', () => {
    expect(rolled('2d6!L!!', [6, 1, 3, 4]).pool).toEqual([10, 3])
  })

  test.each([
    '4d6!2!3',
    '4d6V{1=6}V{2=6}',
    '4d6sasd',
    '4d6!i!r',
    '4d6C{>5}C{<2}',
    '4d6R{1}R{2}',
    '4d6!!2!!3',
    '4d6U{1}U{2}'
  ])('[6.9#15] [6.9#30] a modifier that sets one value appears once: %s is rejected', n =>
    expectRejected(n)
  )

  test('[6.9#36] Plus, Minus, Margin of Success and positional Drop may repeat, and add up', () => {
    expect(rolled('2d6+1+2', [3, 4]).total).toBe(10)
    expect(rolled('2d6-1-2', [3, 4]).total).toBe(4)
    expect(rolled('1d20ms{5}ms{3}', [10]).total).toBe(2)
    expectSameRoll('4d6LL', '4d6L2', [3, 5, 2, 6])
  })

  test('[6.9#36] L and H are one modifier: 4d6LH and 4d6HL are repeats of it', () => {
    expectSameRoll('4d6LH', '4d6HL', [3, 5, 2, 6])
    expect(rolled('4d6LH', [3, 5, 2, 6]).pool).toEqual([3, 5])
  })

  test('[6.9#37] Keep runs where written, beside a positional Drop: 4d6K3L on [1, 2, 3, 4] gives [3, 4]', () => {
    expect(rolled('4d6K3L', [1, 2, 3, 4]).pool).toEqual([3, 4])
  })

  test.each(['4d6D{1}D{2}', '4d6K3K2', '4d6KMKM', '4d6kl2kl'])(
    '[6.9#18] a conditional Drop, a Keep or a Keep Middle is not written twice: %s is rejected',
    n => expectRejected(n)
  )

  test('[6.9#18] write 4d6D{1,2} instead', () => {
    expect(rolled('4d6D{1,2}', [1, 2, 3, 4]).pool).toEqual([3, 4])
  })

  test.each([
    ['4d6UU', '4d6U'],
    ['4d6!!', '4d6!!'],
    ['3d6WW', '3d6W'],
    ['4d6sasa', '4d6sa'],
    ['4d6!i!i', '4d6!i']
  ])('[6.9#19] an operand-free flag may be written twice to the same effect: %s is %s', (a, b) => {
    expectAccepted(a)
    expectSameRoll(a, b, [3, 5, 2, 4, 1, 6])
  })

  test.each(['4d6!L!', '4d6L!L', '4d6UL!U', '4d6L!H', '4d6LK3L'])(
    '[6.9#20] [6.9#38] repeats with another modifier of their phase between them are rejected: %s',
    n => expectRejected(n)
  )

  test('[6.9#38] 4d6K3!L is valid: Keep is not a positional Drop', () => {
    expectAccepted('4d6K3!L')
  })

  test('[6.9#20] [6.3#12] repeats of different phases merge: 4d6L+1L+2', () => {
    expectSameRoll('4d6LL+3', '4d6L2+3', [3, 5, 2, 6])
  })

  test('[6.9#33] arithmetic is not a modifier: an operator may be written any number of times', () => {
    expect(rolled('2d6*2*3', [3, 4]).total).toBe(42)
    expect(rolled('2d6+1*2+3', [3, 4]).total).toBe(12)
    expect(rolled('2d6-1*2-1', [3, 4]).total).toBe(4)
    expect(rolled('2d6+1-2+3', [3, 4]).total).toBe(9)
  })

  test('[6.9#32] Explode Once and Explode Limit are written at most once', () => {
    expectRejected('4d6!o!o')
    expectRejected('4d6!2!2')
    expectRejected('4d6!2!3')
    expectRejected('2d6+1ms{3}+2')
  })
})
