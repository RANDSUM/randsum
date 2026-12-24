import { describe, expect, test } from 'bun:test'
import { isDiceNotation } from '@randsum/roller/validate'
import { addDie, adjustConstant, tightenSigns, toggleModifier } from '../src/internal/edits'

describe('notation edits', () => {
  test('a die adds to a matching pool or starts a new one', () => {
    expect(addDie('', 20)).toBe('1d20')
    expect(addDie('1d20', 20)).toBe('2d20')
    expect(addDie('d20', 20)).toBe('2d20')
    expect(addDie('2d20', 6)).toBe('2d20+1d6')
    expect(addDie('2d20+1d6', 6)).toBe('2d20+2d6')
    expect(addDie('1d20+5', 20)).toBe('1d20+5+1d20')
  })

  test('a die grows a pool that already has modifiers', () => {
    expect(addDie('4d6L', 6)).toBe('5d6L')
    expect(addDie('1d20!', 20)).toBe('2d20!')
    expect(addDie('3d6R{<3}', 6)).toBe('4d6R{<3}')
    expect(addDie('4d6L', 20)).toBe('4d6L+1d20')
  })

  test('the constant steps up and down and disappears at zero', () => {
    expect(adjustConstant('1d20', 1)).toBe('1d20+1')
    expect(adjustConstant('1d20+1', 1)).toBe('1d20+2')
    expect(adjustConstant('1d20+1', -1)).toBe('1d20')
    expect(adjustConstant('1d20', -1)).toBe('1d20-1')
    expect(adjustConstant('1d20+1d8', 1)).toBe('1d20+1d8+1')
    expect(adjustConstant('', 1)).toBe('')
  })

  test('modifiers toggle on the last pool, ahead of the constant', () => {
    expect(toggleModifier('4d6', 'L')).toBe('4d6L')
    expect(toggleModifier('4d6L', 'L')).toBe('4d6')
    expect(toggleModifier('2d20+5', 'L')).toBe('2d20L+5')
    expect(toggleModifier('2d6+3', '!')).toBe('2d6!+3')
    expect(toggleModifier('', 'L')).toBe('')
  })

  test('a count goes ahead of the total modifiers, which it would otherwise replace', () => {
    expect(toggleModifier('4d6*2', 'S{5}')).toBe('4d6S{5}*2')
    expect(toggleModifier('4d6+1L', '#{>=4}')).toBe('4d6#{>=4}+1L')
    expect(toggleModifier('4d6L+2', 'F{1}')).toBe('4d6LF{1}+2')
    expect(isDiceNotation(toggleModifier('4d6*2', 'S{5}'))).toBe(true)
    // After `!` a count takes its #{..} form, or it would read as an explode sequence
    expect(toggleModifier('4d6!*2', 'S{5}')).toBe('4d6!#{>=5}*2')
    expect(toggleModifier('4d6!+1', 'S{5}')).toBe('4d6!#{>=5}+1')
    expect(toggleModifier('4d6!', 'F{1}')).toBe('4d6!#{<=1}')
    // Never inside a condition or a label, and on the last pool whatever its die
    expect(toggleModifier('4dFR{=-1}', '#{>0}')).toBe('4dFR{=-1}#{>0}')
    expect(toggleModifier('4d6[fire-bolt]', 'S{5}')).toBe('4d6[fire-bolt]S{5}')
    expect(toggleModifier('1d20+2d{1,2,3}*2', '#{>1}')).toBe('1d20+2d{1,2,3}#{>1}*2')
  })

  test('each key lands where it rolls as written', () => {
    expect(toggleModifier('4d6L', 'D{1}')).toBe('4d6D{1}L')
    expect(toggleModifier('4d6H!', 'D{1}')).toBe('4d6D{1}H!')
    expect(toggleModifier('4d6D{1}*2', 'S{5}')).toBe('4d6D{1}S{5}*2')
    expect(toggleModifier('4d6L+1*2', 'L')).toBe('4d6+1*2')
    expect(toggleModifier('4d6U+1x6', 'U')).toBe('4d6+1x6')
    expect(toggleModifier('4d6+1x6', 'L')).toBe('4d6L+1x6')
    // Double dice doubles the dice, ahead of the constant; Double total goes last
    expect(toggleModifier('2d6+3', '*2')).toBe('2d6*2+3')
    expect(toggleModifier('3d6**2', '*2')).toBe('3d6*2**2')
    expect(toggleModifier('2d6+3', '**2')).toBe('2d6+3**2')
    expect(adjustConstant('3d6**2', 1)).toBe('3d6**2+1')
    // A die goes ahead of a repeat, which ends the notation
    expect(addDie('4d6Lx6', 8)).toBe('4d6L+1d8x6')
    expect(addDie('2d6x2', 6)).toBe('3d6x2')
    // Crossing zero stops there when a constant already sits before a total modifier
    expect(adjustConstant('2d6+1*2-3', 4)).toBe('2d6+1*2')
    expect(adjustConstant('2d6-1*2+3', -4)).toBe('2d6-1*2')
    // Foundry's max is not a repeat, and a lower-case drop is still a drop
    expect(toggleModifier('4d6max3', 'L')).toBe('4d6max3L')
    expect(adjustConstant('4d6max3', 1)).toBe('4d6max3+1')
    expect(toggleModifier('4d6l!', 'H')).toBe('4d6lH!')
    // An explode key after a bare `!` spells it `x`, so the two do not fuse
    expect(toggleModifier('4d6!', '!r')).toBe('4d6x!r')
    expect(toggleModifier('4d6!', '!p')).toBe('4d6x!p')
    // and the Explode key finds that `x`
    expect(toggleModifier('4d6x!!', '!')).toBe('4d6!!')
    expect(toggleModifier('4d6x', '!')).toBe('4d6')
    expect(toggleModifier('4d6max3', '!')).toBe('4d6max3!')
    // After Compound, the other explode keys still toggle off
    expect(toggleModifier('4d6!!!p', '!p')).toBe('4d6!!')
    expect(toggleModifier('4d6!!!i', '!i')).toBe('4d6!!')
    expect(toggleModifier('4d6!p', '!p')).toBe('4d6')
    // The wild die goes before a drop or keep; a drop after Keep Middle's Keep
    expect(toggleModifier('5d6L', 'W')).toBe('5d6WL')
    expect(toggleModifier('5d6!K3', 'W')).toBe('5d6!WK3')
    expect(toggleModifier('6d6KmK2', 'L')).toBe('6d6LKmK2')
    expect(toggleModifier(toggleModifier('4d6', '!!{>=5}'), '!!{>=5}')).toBe('4d6')
    // `!!!` is Compound then Explode, and each key finds its own
    expect(toggleModifier('4d6!!!', '!!')).toBe('4d6!')
    expect(toggleModifier('4d6!!!', '!')).toBe('4d6!!')
    // A count written as #{..} after `!` still toggles off
    expect(toggleModifier(toggleModifier('4d6L!', 'S{5}'), 'S{5}')).toBe('4d6L!')
    expect(adjustConstant('3d6+1**2', 1)).toBe('3d6+1**2')
    expect(toggleModifier('4d6K', 'L')).toBe('4d6K1L')
    expect(toggleModifier('4d6LU!', 'U')).toBe('4d6L!')
    // Sort and other lowercase modifiers after a key do not hide it
    expect(toggleModifier('4d6Lsa', 'L')).toBe('4d6sa')
    expect(toggleModifier('4d6!sa', '!')).toBe('4d6sa')
    expect(toggleModifier('4d6Lro{1}', 'L')).toBe('4d6ro{1}')
    // A custom-faces pool's faces are never edited
    expect(toggleModifier('2d{-1,0,1}', 'L')).toBe('2d{-1,0,1}L')
    expect(toggleModifier('3d{L,M,H}', 'L')).toBe('3d{L,M,H}L')
    // A drop key joins the drops already on the pool, so its repeats stay together
    expect(toggleModifier('4d6L!', 'H')).toBe('4d6LH!')
    expect(toggleModifier('4d6D{>5}!', 'L')).toBe('4d6D{>5}L!')
    expect(toggleModifier('4d6L!', 'D{1}')).toBe('4d6D{1}L!')
    for (const built of ['4d6LH!', '4d6D{>5}L!', '4d6D{1}L!']) {
      expect(isDiceNotation(built)).toBe(true)
    }
    expect(toggleModifier('4d6!ro{1}', '!')).toBe('4d6ro{1}')
    expect(toggleModifier('4d6!r{1}', '!')).toBe('4d6r{1}')
    expect(adjustConstant('4d6Lx6', 1)).toBe('4d6L+1x6')
    expect(adjustConstant('4d6L+1x6', -1)).toBe('4d6Lx6')
    for (const built of ['4d6D{1}L', '4d6D{1}S{5}*2', '4d6+1*2', '4d6L+1x6', '4d6K1L']) {
      expect(isDiceNotation(built)).toBe(true)
    }
  })

  test('a constant before another total modifier moves in place', () => {
    expect(adjustConstant('2d6+1sa', 1)).toBe('2d6+2sa')
    // Before a multiply a step would not be one, so the key does nothing
    expect(adjustConstant('2d6+1*2', 1)).toBe('2d6+1*2')
    expect(adjustConstant('2d6+1*2', -1)).toBe('2d6+1*2')
    expect(adjustConstant('2d6-1d4', 1)).toBe('2d6-1d4+1')
    expect(adjustConstant('2d6+1g6', 1)).toBe('2d6+1g6+1')
    expect(adjustConstant('1d20+2z6', 1)).toBe('1d20+2z6+1')
    expect(adjustConstant('4dFC{<-1}', 1)).toBe('4dFC{<-1}+1')
    expect(adjustConstant('4dF#{=-1}', 1)).toBe('4dF#{=-1}+1')
    expect(isDiceNotation(adjustConstant('2d6+1*2', 1))).toBe(true)
  })

  test('a modifier already on the pool comes off wherever it is, so no repeat is split', () => {
    expect(toggleModifier('4d6!R{1}', '!')).toBe('4d6R{1}')
    expect(toggleModifier('2d20L!+3', 'L')).toBe('2d20!+3')
    expect(toggleModifier('2d6L+3d8', 'L')).toBe('2d6L+3d8L')
    expect(isDiceNotation(toggleModifier('4d6!R{1}', '!'))).toBe(true)
    expect(toggleModifier('4d6!S{4,6}', '!')).toBe('4d6!S{4,6}!')
    expect(toggleModifier('4d6!P', '!')).toBe('4d6!P!')
    expect(toggleModifier('4d6!R{1}U', '!')).toBe('4d6R{1}U')
    // Taking one off never fuses its neighbours into another modifier
    expect(toggleModifier('4d6KUL', 'U')).toBe('4d6K1L')
    expect(toggleModifier('4d6K!L', '!')).toBe('4d6K1L')
    // A match inside a longer modifier is not the key's modifier
    expect(toggleModifier('4d6!pR{1}', '!')).toBe('4d6!pR{1}!')
    expect(toggleModifier('4d6KLU', 'L')).toBe('4d6KLUL')
    expect(toggleModifier('4d6L2U', 'L')).toBe('4d6L2LU')
  })

  test('a drop on a single die rolls two, so it never drops the only die', () => {
    expect(toggleModifier('1d20', 'L')).toBe('2d20L')
    expect(toggleModifier('d20', 'H')).toBe('2d20H')
    expect(toggleModifier('1d20+5', 'L')).toBe('2d20L+5')
    expect(toggleModifier('1d20!', 'L')).toBe('2d20!L')
    expect(toggleModifier('1d20', '!')).toBe('1d20!')
  })

  test('keys chained together build notation the roller accepts', () => {
    const built = toggleModifier(adjustConstant(addDie(addDie('', 6), 6), 2), '!')
    expect(built).toBe('2d6!+2')
    expect(isDiceNotation(built)).toBe(true)
  })
})

describe('tightenSigns', () => {
  test.each([
    ['d20 + 5', 'd20+5'],
    ['2d6 - 1 + 1d4', '2d6-1+1d4'],
    ['d20 +', 'd20+'],
    [' d20 ', ' d20 '],
    ['d20 + -5', 'd20+-5'],
    ['2d6[a - b] + 1', '2d6[a - b]+1'],
    ['d{a + b, c} + 1', 'd{a + b, c}+1'],
    ['4 d 6', '4 d 6']
  ])('%j becomes %j', (typed, tight) => {
    expect(tightenSigns(typed)).toBe(tight)
  })

  test('a long run of spaces does not slow it down', () => {
    const spaces = ' '.repeat(200_000)
    expect(tightenSigns(`d20${spaces}+${spaces}5`)).toBe('d20+5')
    expect(tightenSigns(`d20${spaces}x`)).toBe(`d20${spaces}x`)
  })
})
