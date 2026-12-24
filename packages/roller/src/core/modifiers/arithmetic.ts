// The arithmetic features (Sections 6.6.3 to 6.6.6, 6.7.6). They are operators
// of the expression, not modifiers of a die, so the evaluator runs them; a roll
// record lists the ones that act on one die expression as these options keys.
import type { OptionKey } from './types'
import type { OptionText } from './types'

export interface ArithmeticFeature {
  readonly feature: string
  readonly option: OptionKey
}

export const ARITHMETIC: readonly ArithmeticFeature[] = [
  { feature: 'Plus', option: 'plus' },
  { feature: 'Minus', option: 'minus' },
  { feature: 'Multiply', option: 'multiply' },
  { feature: 'Integer Divide', option: 'integerDivide' },
  { feature: 'Modulo', option: 'modulo' },
  { feature: 'Multiply Total', option: 'multiplyTotal' }
]

export const integerDivideText: OptionText<number> = {
  category: 'Scale',
  notation: options => {
    return `//${options}`
  },
  describe: options => {
    return [`Integer divide by ${options}`]
  }
}

export const moduloText: OptionText<number> = {
  category: 'Scale',
  notation: options => {
    return `%${options}`
  },
  describe: options => {
    return [`Modulo ${options}`]
  }
}

export const multiplyText: OptionText<number> = {
  category: 'Scale',
  notation: options => {
    return `*${options}`
  },
  describe: options => {
    return [`Multiply dice by ${options}`]
  }
}

export const multiplyTotalText: OptionText<number> = {
  category: 'Scale',
  notation: options => {
    return `**${options}`
  },
  describe: options => {
    return [`Multiply total by ${options}`]
  }
}

export const plusText: OptionText<number> = {
  category: 'Scale',
  // A negative plus is written as a minus.
  notation: options => (options < 0 ? `-${Math.abs(options)}` : `+${options}`),
  describe: options => [`Add ${options}`]
}

export const minusText: OptionText<number> = {
  category: 'Scale',
  notation: options => `-${options}`,
  describe: options => [`Subtract ${options}`]
}
