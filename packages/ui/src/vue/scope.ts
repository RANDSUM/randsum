// <Scope>: <randsum-scope> for Vue. The parts in its default slot share one
// roller, as in plain HTML, so they need no `roller` prop.
import { defineComponent } from 'vue'
import type { DefineSetupFnComponent } from 'vue'
import { renderElement } from '../internal/vue'
import type { RollResult } from '../check'
import '../scope'

export interface ScopeProps {
  readonly notation?: string
}

export type ScopeEmits = {
  change: (notation: string) => true
  roll: (result: RollResult) => true
}

const EMITS: ScopeEmits = { change: () => true, roll: () => true }

export const Scope: DefineSetupFnComponent<ScopeProps, ScopeEmits> = defineComponent<
  ScopeProps,
  ScopeEmits
>(
  (props: ScopeProps, { emit, slots }) =>
    () =>
      renderElement(
        'randsum-scope',
        { ...props },
        {
          onRandsumChange: (event: CustomEvent<{ readonly notation: string }>) => {
            emit('change', event.detail.notation)
          },
          onRandsumRoll: (event: CustomEvent<RollResult>) => {
            emit('roll', event.detail)
          }
        },
        slots['default']?.() ?? []
      ),
  { name: 'RandsumScope', props: ['notation'], emits: EMITS }
)
