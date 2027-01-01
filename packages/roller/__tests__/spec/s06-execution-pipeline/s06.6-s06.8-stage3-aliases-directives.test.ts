import { describe, expect, test } from 'bun:test'
import { roll } from '../../../src/roll'
import { expectAccepted, expectRejected, expectSameRoll, rolled, rolledAtRandom } from '../support'

describe('6.6.1 Stage 3 contract', () => {
  test.each(['5d6#{>3}', '5d6*2', '5d6+3', '5d6-3', '5d6//2', '5d6%4', '5d6**2', '5d6ms{3}'])(
    '[6.6.1#2] [6.6.1#3] %s leaves the pool as it was and writes only the total',
    notation => {
      const values = [6, 1, 5, 2, 4]
      expect(rolled(notation, values).pool).toEqual(rolled('5d6', values).pool)
    }
  )

  test('[6.6.1#3] Count reads the pool', () => {
    expect(rolled('5d6#{>3}', [6, 1, 5, 2, 4]).total).toBe(3)
  })

  test('[6.6.1#4] Stage 3 runs after the pool phase, on the final pool', () => {
    expect(rolled('3d6#{>5}!', [6, 1, 2, 6, 3]).total).toBe(2)
  })

  test('[6.6.1#5] [6.8.1#4] [6.8.1#5] [3.7#10] [3.7#11] [2#20] Sort reorders the pool, never its values or the total', () => {
    const plain = rolled('4d6', [3, 1, 5, 2])
    const sorted = rolled('4d6sa', [3, 1, 5, 2])
    expect(sorted.pool).toEqual([1, 2, 3, 5])
    expect(sorted.total).toBe(plain.total)
    expect(rolled('4d6sd', [3, 1, 5, 2]).pool).toEqual([5, 3, 2, 1])
  })
})

describe('6.6.2 Count', () => {
  test('[6.6.2#2] [6.6.2#4] #{...} makes the total the number of matching dice', () => {
    expect(rolled('5d10#{>=7}', [8, 3, 10, 7, 2]).total).toBe(3)
  })

  test('[6.6.2#13] Scale modifiers in the die expression act on the count', () => {
    expect(rolled('5d10#{>=7}*2+1', [8, 3, 10, 7, 2]).total).toBe(7)
    expect(rolled('5d10#{>=7}ms{1}', [8, 3, 10, 7, 2]).total).toBe(2)
  })

  test('[6.6.2#6] with an upper and a lower condition, Count deducts failures from successes', () => {
    expect(rolled('5d10#{>=7,<=2}', [8, 1, 10, 7, 2]).total).toBe(1)
    expect(rolled('5d10#{>8,<3}', [9, 1, 10, 7, 2]).total).toBe(0)
  })

  test('[6.6.2#7] in deduct mode an exact value counts as a success', () => {
    expect(rolled('4d10#{5,>=9,<=1}', [5, 9, 1, 3]).total).toBe(1)
  })

  test('[6.6.2#8] an exact value with only lower conditions is not deduct mode: 4d6#{6,<=1} on [6, 6, 1, 3] is 3', () => {
    expect(rolled('4d6#{6,<=1}', [6, 6, 1, 3]).total).toBe(3)
  })

  test.each(['5d10S{7,7}', '5d10#{>=7,<=7}', '5d10#{>=3,<8}', '5d10#{=2,>=9,<=2}'])(
    '[6.6.2#14] [6.6.2#10] no value can be both a success and a failure: %s is rejected',
    n => expectRejected(n)
  )

  test('[6.6.2#10] #{>7,<8} is valid, since no integer is both', () => {
    expectAccepted('5d10#{>7,<8}')
  })

  test('[6.6.2#11] Count leaves the pool size alone', () => {
    expect(rolled('5d10#{>=7}', [8, 3, 10, 7, 2]).pool).toHaveLength(5)
  })
})

describe('6.6.3 to 6.6.6 Scale primitives', () => {
  test('[6.6.3#7] [6.6.3#8] [6.6.3#9] * multiplies its two operands; after a die expression and a number, that total', () => {
    expect(rolled('2d6*3', [2, 4]).total).toBe(18)
    expect(rolled('2d6+1*3', [2, 4]).total).toBe(9)
    expect(
      rolled('1d6*1d4', [
        [3, 6],
        [2, 4]
      ]).total
    ).toBe(6)
  })

  test('[6.6.4#7] [6.6.4#8] [6.6.4#9] + adds its two operands, and as a sign leaves its operand unchanged', () => {
    expect(rolled('2d6+5', [3, 4]).total).toBe(12)
    expectSameRoll('+1d6', '1d6', [4])
  })

  test('[6.6.5#8] [6.6.5#9] [6.6.5#10] // truncates toward zero, and binds tighter than -', () => {
    expect(rolled('2d6//3', [4, 5]).total).toBe(3)
    expect(rolled('(1d6-7)//2', [1]).total).toBe(-3)
    expect(rolled('1d6-7//2', [1]).total).toBe(-2)
  })

  test.each(['2d6//0', '2d6//-2'])(
    '[6.6.5#11] a divisor written as 0 is an error: %s is rejected',
    n => expectRejected(n)
  )

  test('[6.6.6#8] [6.6.6#9] %N leaves the remainder, with the sign of the total: 1d6-8%3 on [1] is -1', () => {
    expect(rolled('2d6%4', [3, 5]).total).toBe(0)
    expect(rolled('2d6%5', [3, 5]).total).toBe(3)
    expect(rolled('1d6-8%3', [1]).total).toBe(-1)
  })

  test.each(['2d6%0', '2d6%-3'])('[6.6.6#10] N is a positive integer: %s is rejected', n =>
    expectRejected(n)
  )

  test('[6.6.3#5] [6.6.4#5] [6.6.5#6] [6.6.6#6] Scale modifiers leave the pool size alone', () => {
    expect(rolled('3d6*2+1//2%5', [1, 2, 3]).pool).toHaveLength(3)
  })
})

describe('6.7 Aliases', () => {
  test('[6.7#1] [6.7#2] [3.2#2] [3.6#7] [2#2] a notation with an alias rolls as its de-aliased form', () => {
    expectSameRoll('4d6K3', '4d6L1', [2, 5, 3, 6])
    expectSameRoll('4d6ro{1}', '4d6R{1}', [2, 5, 3, 6])
    expectSameRoll('2d6-3', '2d6+3*1-6', [4, 5])
    expectSameRoll('5d10S{7}', '5d10#{>=7}', [8, 3, 10, 7, 2])
    expectSameRoll('5d10F{3}', '5d10#{<=3}', [8, 3, 10, 1, 2])
  })

  test('[6.7#4] an alias may be written where its primitive may not: ms{N} before other modifiers, -N not', () => {
    expectAccepted('4d6ms{10}L')
    expectRejected('4d6-10L')
    expectAccepted('2d6*2+3**2')
    expectAccepted('2d6*2+3*2')
  })

  test('[6.7.1#1] [6.7.1#2] [6.7.1#4] KN keeps the N highest, which is dropping the Q - N lowest', () => {
    expect(rolled('4d6K3', [2, 5, 3, 6]).pool).toEqual([5, 3, 6])
    expectSameRoll('4d6K3', '4d6L', [2, 5, 3, 6])
  })

  test('[6.7.1#1] [6.7.1#4] klN keeps the N lowest, which is dropping the Q - N highest', () => {
    expect(rolled('4d6kl2', [5, 1, 5, 3]).pool).toEqual([1, 3])
    expectSameRoll('4d6kl2', '4d6H2', [5, 1, 5, 3])
  })

  test('[6.7.1#4] [6.7.1#12] a Keep of more dice than the pool holds when it runs keeps every die', () => {
    expect(rolled('4d6L2K3', [1, 2, 3, 4]).pool).toEqual([3, 4])
    expect(rolled('4d6D{1}K3', [1, 1, 3, 4]).pool).toEqual([3, 4])
    expect(rolled('4d6D{1}kl3', [1, 1, 3, 4]).pool).toEqual([3, 4])
  })

  test('[6.7.1#1] [6.7.1#11] KH is Keep highest written out: KHN is KN', () => {
    expectSameRoll('4d6KH3', '4d6K3', [2, 5, 3, 6])
    expectSameRoll('2d20kh1', '2d20K1', [4, 17])
    expectSameRoll('2d20kh', '2d20K', [4, 17])
  })

  test('[6.7.1#5] Q is the pool when Keep runs: 4d6!K3 on [6, 1, 2, 3] with an explosion of 4 keeps [6, 3, 4]', () => {
    expect(rolled('4d6!K3', [6, 1, 2, 3, 4]).pool).toEqual([6, 3, 4])
  })

  test('[6.7.1#6] N defaults to 1', () => {
    expect(rolled('4d6K', [2, 5, 3, 6]).pool).toEqual([6])
    expect(rolled('4d6kl', [2, 5, 3, 6]).pool).toEqual([2])
  })

  test.each(['4d6K0', '2d6K3', '4d6kl0', '2d6kl3', '4d6KH0'])(
    '[6.7.1#7] N is from 1 to the quantity: %s is rejected',
    n => expectRejected(n)
  )

  test('[6.7.1#8] Keep highest and Keep lowest do not combine', () => {
    expectRejected('4d6K2kl')
    expectRejected('4d6kl2K')
  })

  test('[6.7.2#1] [6.7.2#2] [6.7.2#3] KMN drops the N lowest and N highest, N defaulting to 1', () => {
    expect(rolled('6d6KM', [1, 4, 3, 5, 2, 6]).pool).toEqual([4, 3, 5, 2])
    expect(rolled('6d6KM2', [1, 4, 3, 5, 2, 6]).pool).toEqual([4, 3])
    expectSameRoll('6d6KM2', '6d6L2H2', [1, 4, 3, 5, 2, 6])
  })

  test('[6.7.2#4] Keep Middle adds to other positional drops: 5d6KML drops the two lowest and the highest', () => {
    expect(rolled('5d6KML', [1, 4, 3, 5, 2]).pool).toEqual([4, 3])
  })

  test('[6.7.3#1] [6.7.3#2] [6.7.3#4] ro{...} rerolls each match once and the new value stands', () => {
    expect(rolled('4d6ro{1}', [1, 1, 3, 4, 1, 2]).pool).toEqual([1, 2, 3, 4])
    expect(rolled('4d6ro{1}', [1, 3, 5, 4, 2]).pool).toEqual([2, 3, 5, 4])
  })

  test('[6.7.3#3] Reroll Once takes no count: 4d6ro{1}2 is rejected', () => {
    expectRejected('4d6ro{1}2')
  })

  test('[6.7.4#8] - before an operand with nothing to its left negates it', () => {
    expect(rolled('-1d6+2', [4]).total).toBe(-2)
    expect(rolled('-(1d6+2)', [4]).total).toBe(-6)
  })

  test('[6.7.4#6] [6.7.4#7] [6.7.4#7] -N is +(-N)', () => {
    expect(rolled('2d6-3', [4, 5]).total).toBe(6)
    expect(rolled('1d6-7', [1]).total).toBe(-6)
  })

  test('[6.7.5#1] [6.7.5#2] [6.7.5#3] ms{N} subtracts the target: how far above or below it the roll landed', () => {
    expect(rolled('1d20ms{15}', [18]).total).toBe(3)
    expect(rolled('1d20ms{15}', [11]).total).toBe(-4)
    expectSameRoll('1d20ms{15}', '1d20-15', [11])
  })

  test('[6.7.6#1] [6.7.6#2] [6.7.6#7] [6.7.6#9] **N multiplies everything before it in its expression', () => {
    expectSameRoll('2d6+3**2', '(2d6+3)*2', [3, 4])
    expect(rolled('2d6+3**2', [3, 4]).total).toBe(20)
    expect(rolled('2d6+3*2', [3, 4]).total).toBe(13)
    expect(rolled('2d6**2', [3, 4]).total).toBe(14)
    expect(
      rolled('1d20+2d6+3**2', [
        [10, 20],
        [3, 6],
        [4, 6]
      ]).total
    ).toBe(40)
    expect(
      rolled('1d20+(2d6+3**2)', [
        [10, 20],
        [3, 6],
        [4, 6]
      ]).total
    ).toBe(30)
    expect(
      rolled('{2d6+1**2,1d4}K', [
        [3, 6],
        [4, 6],
        [2, 4]
      ]).total
    ).toBe(16)
  })

  test('[6.7.6#8] [6.7.6#10] [F#140] its operand is a number, and the expression continues from the product', () => {
    expect(rolled('2d6**2+1', [3, 4]).total).toBe(15)
    expect(rolled('(2d6+1**2)*3', [3, 4]).total).toBe(48)
    expectRejected('2d6**1d4')
  })

  test('[6.7.6#9] one Multiply and one Multiply Total may share a die expression: 2d6*2+3**2', () => {
    expect(rolled('2d6*2+3**2', [3, 4]).total).toBe((7 * 2 + 3) * 2)
  })

  test('[6.7.7#1] [6.7.7#2] [6.7.7#4] S{N} counts the dice at or above N', () => {
    expect(rolled('5d10S{7}', [8, 3, 10, 7, 2]).total).toBe(3)
  })

  test('[6.7.7#1] [6.7.7#3] S{N,B} is #{>=N,<=B}, in deduct mode', () => {
    expect(rolled('5d10S{7,2}', [8, 1, 10, 7, 2]).total).toBe(1)
    expectSameRoll('5d10S{7,2}', '5d10#{>=7,<=2}', [8, 1, 10, 7, 2])
  })

  test('[6.7.8#1] [6.7.8#2] [6.7.8#3] F{N} counts the dice at or below N', () => {
    expect(rolled('5d10F{3}', [8, 3, 10, 1, 2]).total).toBe(3)
  })

  test('[6.7.9#1] [6.7.9#2] [6.7.9#3] !i walks the standard sizes above the die', () => {
    expectSameRoll('1d6!i', '1d6!s{8,10,12,20,100}', [6, [8, 8], [3, 10]])
    expectSameRoll('1d20!i', '1d20!s{100}', [20, [5, 100]])
    expect(rolled('1d100!i', [100]).pool).toEqual([100])
  })

  test('[6.7.10#1] [6.7.10#2] [6.7.10#3] !r walks the standard sizes below the die, descending', () => {
    expectSameRoll('1d20!r', '1d20!s{12,10,8,6,4}', [20, [12, 12], [3, 10]])
    expectSameRoll('1d6!r', '1d6!s{4}', [6, [2, 4]])
    expect(rolled('1d4!r', [4]).pool).toEqual([4])
  })

  test('[6.7.10#4] [6.7.10#5] Reduction takes no condition block: !r{ and !ro{ are Explode then Reroll', () => {
    expectSameRoll('4d6!R{1}', '4d6!R{1}', [1, 3, 6, 2, 5, 4])
    expect(rolled('4d6!R{1}', [1, 3, 6, 2, 5, 4]).pool).toEqual([4, 3, 6, 2, 5])
    expect(rolled('4d6!ro{1}', [1, 3, 6, 2, 5, 1]).pool).toEqual([1, 3, 6, 2, 5])
  })
})

describe('6.8 Non-modifier features', () => {
  test('[6.8#1] [2#16] [6.8.2#5] annotations change neither the pool nor the total', () => {
    expectSameRoll('2d6+3[fire]', '2d6+3', [4, 5])
  })

  test('[6.8.1#1] [6.8.1#2] sa sorts ascending and sd descending', () => {
    expect(rolled('4d6sa', [3, 1, 5, 2]).pool).toEqual([1, 2, 3, 5])
    expect(rolled('4d6sd', [3, 1, 5, 2]).pool).toEqual([5, 3, 2, 1])
  })

  test('[6.8.1#5] Sort runs after the pool is final', () => {
    expect(rolled('3d6sa!', [6, 1, 2, 3]).pool).toEqual([1, 2, 3, 6])
  })

  test('[6.8.2#1] [6.8.2#2] [6.8.2#4] [6.8.2#9] an annotation labels its die expression', () => {
    expect(rolled('2d6+3[fire]', [4, 5]).result.rolls[0]?.label).toBe('fire')
    expect(rolled('1d8[healing]', [4]).result.rolls[0]?.label).toBe('healing')
    const multi = rolled('1d20+5+2d6[fire]', [
      [10, 20],
      [3, 6],
      [4, 6]
    ])
    expect(multi.result.rolls[1]?.label).toBe('fire')
  })

  test('[6.8.2#10] an annotation names the last die expression before it, at any depth: (1d6)+3[x]', () => {
    expect(rolled('(1d6)+3[x]', [4]).result.rolls[0]?.label).toBe('x')
    expect(roll('{1d6,1d8}+3[x]').rolls.map(r => r.label)).toEqual([undefined, 'x'])
  })

  test.each(['3[x]+1d6', '(1d6)[x]', '{1d6,1d8}[x]'])(
    '[6.8.2#11] an annotation with no die expression before it, or straight after ) or }, is rejected: %s',
    n => expectRejected(n)
  )

  test('[6.8.2#6] one annotation, after the die core or any modifier', () => {
    expectSameRoll('2d6+3[fire]', '2d6[fire]+3', [4, 5])
    expect(rolled('2d6[fire]+3', [4, 5]).result.rolls[0]?.label).toBe('fire')
    expectRejected('2d6[a][b]')
    expectRejected('2d6[a]+3[b]')
  })

  test('[6.8.2#7] annotation text is one or more allowed characters', () => {
    expectRejected('2d6[]')
    expectAccepted('2d6[x]')
    expectAccepted('2d6[fire damage]')
  })

  test('[6.8.2#8] [12#12] [12#13] annotation text carries no language tag and is kept as written', () => {
    expect(rolled('1d6[עברית]', [3]).result.rolls[0]?.label).toBe('עברית')
  })

  test('[6.8.3#1] [6.8.3#2] [6.8.3#4] [6.8.3#5] [6.8.3#12] [2#17] xN evaluates the notation N times, each its own result', () => {
    const { result } = rolled('4d6Lx2', [6, 1, 3, 2, 4, 4, 2, 5])
    expect(result.rolls.map(r => r.rolls)).toEqual([
      [6, 3, 2],
      [4, 4, 5]
    ])
    expect(result.rolls.map(r => r.total)).toEqual([11, 13])
  })

  test('[6.8.3#5] 1d20+2d6x3 repeats both die expressions three times', () => {
    expect(rolledAtRandom('1d20+2d6x3').result.rolls).toHaveLength(6)
    expect(rolledAtRandom('4d6Lx6').result.rolls).toHaveLength(6)
  })

  test('[6.8.3#6] [6.8.3#7] repeat is expanded before the pipeline; each evaluation has its own pool and total', () => {
    const { result } = rolled('2d6+3x3', [1, 2, 3, 4, 5, 6])
    expect(result.rolls.map(r => r.total)).toEqual([6, 10, 14])
  })

  test('[6.8.3#8] [6.8.3#14] repeat comes last; 2d6x2+3 is Foundry explode, 4d6Lx6[stats] is rejected', () => {
    expectRejected('4d6Lx6[stats]')
    expectAccepted('4d6L[stats]x6')
    expect(rolled('2d6x2+3', [2, 3, 4]).pool).toEqual([2, 3, 4])
  })

  test('[6.8.3#10] consecutive repeats multiply: 4d6x2x3 is six evaluations', () => {
    expect(rolledAtRandom('4d6x2x3').result.rolls).toHaveLength(6)
  })

  test.each(['4d6x0', '4d6x02'])('[6.8.3#11] N is a positive integer: %s is rejected', n =>
    expectRejected(n)
  )

  test('[6.8.3#13] the reference implementation reports the sum of the evaluations as well', () => {
    const r = roll('2d6+3x3', { randomFn: () => 0 })
    expect(r.total).toBe(r.rolls.reduce((sum, x) => sum + (x.total ?? Number.NaN), 0))
  })
})
