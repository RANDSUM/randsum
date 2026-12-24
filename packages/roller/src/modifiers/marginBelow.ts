import { marginBelowSchema } from '../notation/definitions/marginBelow'
import type { ModifierDefinition } from './schema'
import { createScaleBehavior } from './shared/scale'

export const marginBelowModifier: ModifierDefinition<number> = {
  ...marginBelowSchema,
  ...createScaleBehavior((total, target) => target - total)
}
