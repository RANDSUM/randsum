import { describe, expect, test } from 'bun:test'
import { roll } from '../../../src/roll'
import { expectAccepted, expectRejected, expectSameRoll, rolled } from '../support'

const D10 = [7, 1, 9, 2, 10, 4, 3, 8, 5, 6]

describe('8.9 Alternative spellings', () => {
  test('[8.9#35] [8.9#36] [1.1#6] a roll copied from Foundry reads as it does there', () => {
    expect(rolled('2d20kh1', [4, 17]).total).toBe(17)
    expect(rolled('4d6dh', [2, 6, 3, 5]).pool).toEqual([2, 3, 5])
    expect(rolled('4d10min3', [1, 2, 7, 10]).pool).toEqual([3, 3, 7, 10])
  })

  test('[8.9#3] each spelling is an alias, and the roller renders the RDN form', () => {
    expectSameRoll('4d10d2', '4d10L2', D10)
    expect(String(roll('4d10dh2').rolls[0]?.notation)).toBe('4d10H2')
  })

  test('[8.9#37] kh and khN are KH and KHN', () => {
    expectSameRoll('4d6kh2', '4d6K2', [2, 5, 3, 6])
    expectSameRoll('4d6kh', '4d6K', [2, 5, 3, 6])
  })

  test('[8.9#5] [8.9#6] c is an unbraced condition; a number alone is equality, S the sides', () => {
    expectSameRoll('4d10cs>=8', '4d10#{>=8}', D10)
    expectSameRoll('4d10cs8', '4d10#{=8}', D10)
    expectSameRoll('4d10cs', '4d10#{=10}', D10)
  })

  test('[8.9#38] without a condition: 1 for reroll, failure and deduction; S for explosion and success', () => {
    expectSameRoll('4d10r', '4d10ro{1}', [1, 2, 3, 4, 5])
    expectSameRoll('4d10cf', '4d10#{=1}', D10)
    expectSameRoll('4d10cs', '4d10#{=10}', D10)
    expectSameRoll('4d10x', '4d10!', [10, 2, 3, 4, 5])
    expectSameRoll('4d10cs>=8df', '4d10S{8,1}', D10)
  })

  test('[8.9#39] [8.9#9] d, dN, dl, dlN are Drop lowest', () => {
    expectSameRoll('4d10d', '4d10L', D10)
    expectSameRoll('4d10d2', '4d10L2', D10)
    expectSameRoll('4d10dl', '4d10L', D10)
    expectSameRoll('4d10dl2', '4d10L2', D10)
  })

  test('[8.9#10] dh and dhN are Drop highest', () => {
    expectSameRoll('4d10dh', '4d10H', D10)
    expectSameRoll('4d10dh2', '4d10H2', D10)
  })

  test('[8.9#11] r and rc reroll each matching die once', () => {
    expectSameRoll('4d10r', '4d10ro{1}', [1, 2, 3, 4, 1])
    expectSameRoll('4d10r<3', '4d10ro{<3}', [1, 2, 3, 4, 1, 2])
    expect(rolled('1d20r<3', [2, 1]).pool).toEqual([1])
  })

  test('[8.9#12] rr and rrc reroll while the die matches', () => {
    expectSameRoll('4d10rr', '4d10R{1}', [1, 2, 3, 4, 1, 5])
    expectSameRoll('4d10rr<3', '4d10R{<3}', [1, 2, 3, 4, 1, 2, 9, 8])
  })

  test('[8.9#13] x and xc explode', () => {
    expectSameRoll('4d10x+1', '4d10!+1', [10, 2, 3, 4, 5])
    expectSameRoll('4d10x>8+1', '4d10!{>8}+1', [9, 2, 3, 4, 5])
  })

  test('[8.9#60] [8.9#61] [8.9#62] minN, maxN, and both in either order, are Cap', () => {
    expectSameRoll('4d10min3', '4d10C{<3}', D10)
    expectSameRoll('4d10max8', '4d10C{>8}', D10)
    expectSameRoll('4d10min3max8', '4d10C{<3,>8}', D10)
    expectSameRoll('4d10max8min3', '4d10C{<3,>8}', D10)
    expectSameRoll('4d10mi3', '4d10C{<3}', D10)
    expectSameRoll('4d10ma8', '4d10C{>8}', D10)
    expectSameRoll('4d10mi3ma8', '4d10C{<3,>8}', D10)
    expectSameRoll('4d10ma8mi3', '4d10C{<3,>8}', D10)
  })

  test('[8.9#17] cs and csc count successes', () => {
    expectSameRoll('5d10cs', '5d10#{=10}', D10)
    expectSameRoll('5d10cs>7', '5d10#{>7}', D10)
  })

  test('[8.9#18] cf and cfc count failures', () => {
    expectSameRoll('5d10cf', '5d10#{=1}', D10)
    expectSameRoll('5d10cf<3', '5d10#{<3}', D10)
  })

  test('[8.9#19] [8.9#47] csc with dfc counts successes less failures, as S{N,B}', () => {
    expectSameRoll('4d6cs6df1', '4d6S{6,1}', [6, 6, 1, 3])
    expect(rolled('4d6cs6df1', [6, 6, 1, 3]).total).toBe(1)
  })

  test('[8.9#20] even and odd count even or odd dice', () => {
    expectSameRoll('6d6even', '6d6#{2,4,6}', [1, 2, 3, 4, 5, 6])
    expectSameRoll('6d6odd', '6d6#{1,3,5}', [1, 2, 4, 4, 5, 6])
  })

  test('[8.9#21] msN, ms>=N, ms>N and ms=N are Margin of Success', () => {
    expectSameRoll('1d20ms15', '1d20ms{15}', [18])
    expectSameRoll('1d20ms>=15', '1d20ms{15}', [18])
    expectSameRoll('1d20ms>15', '1d20ms{15}', [18])
    expectSameRoll('1d20ms=15', '1d20ms{15}', [18])
  })

  test('[8.9#22] [8.9#45] RDN forms match first, and x with digits alone is a repeat', () => {
    expectSameRoll('4d6R{1}', '4d6R{1}', [1, 2, 3, 4, 5])
    expect(rolled('4d6D{1}', [1, 2, 3, 4]).pool).toEqual([2, 3, 4])
    expect(rolled('4d6C{>5}', [6, 2, 3, 4]).pool).toEqual([5, 2, 3, 4])
    expect(
      rolled(
        '4d6x2x3',
        Array.from({ length: 24 }, () => 3)
      ).result.rolls
    ).toHaveLength(6)
  })

  test('[8.9#24] an x with a bare number explodes only when more notation follows', () => {
    expect(rolled('2d6x2', [2, 3, 4, 5]).result.rolls).toHaveLength(2)
    expect(rolled('2d6x2+3', [2, 3, 4]).result.rolls).toHaveLength(1)
  })

  test('[8.9#71] an explosion spelling with an exact face must name a face of the die', () => {
    expectAccepted('5d10x10cs>=8')
    expectAccepted('5d10x=10cs>=8')
    expectAccepted('1d6e6')
    expectRejected('1d6x10+1')
    expectRejected('1d6x=7+1')
    ;['1d6e7', '1d6ra7', '1d6!=7', '1d6!!=7', '1d6!p=7'].forEach(expectRejected)
  })

  test('[8.9#26] [8.9#27] a target from the die needs faces 1 to S', () => {
    expectAccepted('2d%cs')
    expectAccepted('3DD6cs')
    expectRejected('4dFcs')
    expectRejected('z6x+1')
    expectRejected('d{1,2,3}r')
    expectRejected('4dFeven')
    expectRejected('z6odd')
    expectAccepted('4dFcs>0')
  })

  test('[8.9#28] even and odd are rejected past 100 sides', () => {
    expectAccepted('2d100even')
    expectRejected('2d101even')
    expectRejected('2d1000odd')
  })

  test.each(['4d10cs<8df1', '4d10cs>=8df>2', '4d10cs=8df1'])(
    '[8.9#48] cs must be at or above and df at or below; any other pairing is rejected: %s',
    n => expectRejected(n)
  )

  test('[8.9#48] the accepted pairings', () => {
    expectAccepted('4d10cs>=8df<=1')
    expectAccepted('4d10cs>7df<2')
    expectAccepted('4d10csdf')
    expectAccepted('4d10cs>=8df=1')
  })

  test('[8.9#32] a rewritten spelling obeys the RDN rules', () => {
    expectRejected('2d6cs6cf1')
    expectRejected('2d6min2min3')
    expectRejected('4dFx+1')
    expectRejected('4d6+2dh')
  })

  test('[8.9#40] xo and xoc are Explode Once', () => {
    expectSameRoll('6d10xo', '6d10!o', [10, 3, 10, 5, 1, 2, 10, 4])
    expect(rolled('6d10xo', [10, 3, 10, 5, 1, 2, 10, 4]).total).toBe(45)
    expectSameRoll('6d10xo>8', '6d10!o{>8}', [9, 3, 10, 5, 1, 2, 10, 4])
  })

  test('[8.9#41] [8.9#46] xNc is Explode Limit, at most N new dice in the die expression', () => {
    expectSameRoll('6d10x5=10', '6d10!5{=10}', [10, 3, 4, 5, 6, 2, 10, 10, 10, 10, 10])
    expect(rolled('6d10x5=10', [10, 3, 4, 5, 6, 2, 10, 10, 10, 10, 10]).total).toBe(80)
    // x1=10 adds one die in all; xo adds one for each 10.
    expect(rolled('3d10x1=10', [10, 10, 1, 4]).pool).toEqual([10, 10, 1, 4])
    expect(rolled('3d10xo', [10, 10, 1, 4, 5]).pool).toEqual([10, 10, 1, 4, 5])
  })

  test('[8.9#42] [8.9#49] df with no cs is Deduct Failures', () => {
    expectSameRoll('4d6df', '4d6df{=1}', [6, 6, 1, 3])
    expectSameRoll('4d6df<3', '4d6df{<3}', [6, 2, 1, 3])
    expect(rolled('4d6df1', [6, 6, 1, 3]).total).toBe(14)
  })

  test('[8.9#43] sf and sfc are Subtract Failures', () => {
    expectSameRoll('3d6sf', '3d6sf{=1}', [1, 4, 6])
    expectSameRoll('3d6sf<3', '3d6sf{<3}', [1, 4, 6])
    expect(rolled('3d6sf<3', [1, 4, 6]).total).toBe(9)
  })

  test('[8.9#44] ms<N and ms<=N are Margin Below', () => {
    expectSameRoll('1d20ms<15', '1d20ms{<15}', [10])
    expectSameRoll('1d20ms<=15', '1d20ms{<15}', [10])
    expect(rolled('1d20ms<15', [10]).total).toBe(5)
  })

  test('[8.9#50] chat commands are rejected; pool groups, coins and parentheses are notation', () => {
    ;['/r 2d6', '#2d6', '[[2d6]]'].forEach(expectRejected)
    ;['{4d6,3d8}kh', '1dc', '(2d6+1)*2'].forEach(expectAccepted)
  })
  describe('spellings of other dice libraries', () => {
    const R = [5, 2, 6, 3, 1, 2, 4, 3, 6, 1, 5, 2]

    test('[8.9#51] pl and plN are Drop lowest', () => {
      expectSameRoll('4d6pl', '4d6L', R)
      expectSameRoll('4d6pl2', '4d6L2', R)
    })

    test('[8.9#52] ph and phN are Drop highest', () => {
      expectSameRoll('4d6ph', '4d6H', R)
      expectSameRoll('4d6PH2', '4d6H2', R)
      expect(rolled('4d6ph', [2, 6, 3, 5]).pool).toEqual([2, 3, 5])
    })

    test('[8.9#53] pc drops the dice that match', () => {
      expectSameRoll('4d6p<3', '4d6D{<3}', R)
      expectSameRoll('4d6p6', '4d6D{6}', R)
    })

    test('[8.9#54] ro and roc reroll each matching die once', () => {
      expectSameRoll('4d6ro', '4d6ro{1}', [1, 2, 6, 3, 4, 5])
      expectSameRoll('4d6ro<3', '4d6ro{<3}', [1, 2, 6, 3, 4, 5])
    })

    test('[8.9#55] ec explodes', () => {
      expectSameRoll('4d6e6', '4d6!{6}', R)
      expectSameRoll('4d6e>4', '4d6!{>4}', R)
    })

    test('[8.9#56] [8.9#65] ! with an operator explodes on that condition', () => {
      expectSameRoll('4d6!>4', '4d6!{>4}', R)
      expectSameRoll('4d6!=6', '4d6!{=6}', R)
      expectSameRoll('4d6!>=5', '4d6!{>=5}', R)
      expectSameRoll('4d6!<2', '4d6!{<2}', R)
      expectSameRoll('4d6!<=1', '4d6!{<=1}', R)
    })

    test('[8.9#57] !! with an operator compounds on that condition', () => {
      expectSameRoll('4d6!!>4', '4d6!!{>4}', R)
      expectSameRoll('4d6!!=6', '4d6!!{=6}', R)
    })

    test('[8.9#58] !p with an operator penetrates on that condition', () => {
      expectSameRoll('4d6!p>4', '4d6!p{>4}', R)
      expectSameRoll('4d6!p>=5', '4d6!p{>=5}', R)
    })

    test('[8.9#65] a number alone after ! keeps its RDN meaning', () => {
      expectSameRoll('4d6!4', '4d6!4{6}', R)
    })

    test('[8.9#59] rac explodes at most one new die', () => {
      expectSameRoll('4d6ra6', '4d6!1{6}', R)
      expectSameRoll('4d6ra>4', '4d6!1{>4}', R)
    })

    test('[8.9#63] [8.9#72] a bare condition after a die expression counts', () => {
      expectSameRoll('4d6>=4', '4d6#{>=4}', R)
      expectSameRoll('4d6>4', '4d6#{>4}', R)
      expectSameRoll('4d6<3', '4d6#{<3}', R)
      expectSameRoll('4d6<=2', '4d6#{<=2}', R)
      expectSameRoll('4d6=6', '4d6#{=6}', R)
      expectSameRoll('4d6L>=4', '4d6L#{>=4}', R)
      expect(rolled('4d6>=4', [5, 2, 6, 3]).total).toBe(2)
      ;['4d6>=4#{>5}', '4d6>=4cs6'].forEach(expectRejected)
    })

    test('[8.9#64] [8.9#69] s alone sorts ascending; s before {, a, d or f is the modifier it begins', () => {
      expectSameRoll('4d6s', '4d6sa', R)
      expect(rolled('4d6s', [5, 6, 1, 2]).pool).toEqual([1, 2, 5, 6])
      ;['4d6sf', '4d6sf<2', '4d6sd', '4d6s{5}'].forEach(expectAccepted)
    })

    test('[8.9#66] only the operators of Section 5.1 are conditions', () => {
      expectRejected('4d6!<>3')
    })

    test('[8.9#67] ec, rac and pc need a condition', () => {
      ;['4d6e', '4d6ra', '4d6p'].forEach(expectRejected)
    })

    test('[8.9#74] in xNc the condition carries an operator', () => {
      expectAccepted('6d10x1=10')
    })

    test('[8.9#75] a bare condition straight after a braceless explosion is an error', () => {
      ;['4d6!o>4', '4d6!3>4', '4d6!!2>4', '4d6!i>4', '4d6!r>4', '4d6!>4>=5', '4d6e6>=3'].forEach(
        expectRejected
      )
      ;['4d6!o{>4}', '4d6!o#{>4}'].forEach(expectAccepted)
    })
  })
})
