// <RollsBy>: <randsum-rolls-by> for Vue, the "Rolls by RANDSUM" footer stamp.
import { defineComponent } from 'vue'
import type { DefineSetupFnComponent } from 'vue'
import { renderElement } from '../internal/vue'
import type { RollsByVariant } from '../rolls-by'
import '../rolls-by'

export type { RollsByVariant } from '../rolls-by'

export interface RollsByProps {
  readonly href?: string
  /** The link's target, such as `_blank` (which adds `rel="noopener"`). */
  readonly target?: string
  /** `outline` (the default) or `knockout`, for small sizes. */
  readonly variant?: RollsByVariant
  /** Shows only the mark, without "Rolls by". */
  readonly markOnly?: boolean
}

export const RollsBy: DefineSetupFnComponent<RollsByProps> = defineComponent(
  (props: RollsByProps) => () => renderElement('randsum-rolls-by', { ...props }),
  { name: 'RandsumRollsBy', props: ['href', 'target', 'variant', 'markOnly'] }
)
