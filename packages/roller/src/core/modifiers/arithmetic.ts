// The arithmetic features (Sections 6.6.3 to 6.6.6, 6.7.6). They are operators
// of the expression, not modifiers of a die, so the evaluator runs them; a roll
// record lists the ones that act on one die expression as these options keys.
import type { OptionKey } from './types'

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
