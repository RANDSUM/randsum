export { roll } from './roll'

export * from './validate'
export * from './errors'
export type {
  CustomFacesNotation,
  DrawDieNotation,
  ExpressionNotation,
  GeometricDieNotation,
  FateDieNotation,
  PercentileDie,
  RandomDie,
  RandomFn,
  RollArgument,
  RollConfig,
  ZeroBiasNotation
} from './types/core'

export type {
  RollExpression,
  RollOperator,
  RollParams,
  RollRecord,
  RollStep,
  RollerRollResult
} from './types/results'
export type { ExplosionChain } from './types/modifiers'

export type {
  ComparisonOptions,
  ExplodeLimitOptions,
  CountOptions,
  DiceNotation,
  DropOptions,
  KeepOptions,
  ModifierOptions,
  ReplaceOptions,
  RerollOptions,
  UniqueOptions,
  ValidationErrorInfo,
  ValidationResult
} from './notation/types'

export { tokenize } from './notation/tokenize'
export type { Token, TokenCategory, ModifierCategory } from './notation/tokenize'
export { suggestNotationFix } from './notation/suggestions'
