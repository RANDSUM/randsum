// <Readout>: the total and its steps for React Native, or what to do before
// there is one. Give it the state from useRoller as `roller`.
import type React from 'react'
import { createElement as h } from 'react'
import { Text, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import { EMPTY_COPY } from '../internal/copy'
import { useStyles } from '../internal/native/styles'
import { useWatch } from '../internal/native/watch'
import { shownWords } from '../internal/words'
import type { RollerState } from '../roller-state'
import { RollSteps } from './roll-steps'
import type { StepsLayout } from './roll-steps'

export type { RollerState } from '../roller-state'
export type { StepsLayout }

export interface ReadoutProps {
  readonly roller: RollerState
  /** Shown beside the total, such as a Roll again button. */
  readonly actions?: React.ReactNode
  /** `lanes` (the default) gives each die a column down the steps; `stacks` keeps one row of dice. */
  readonly layout?: StepsLayout
  /** The larger total that the max roller shows. */
  readonly large?: boolean
  readonly style?: StyleProp<ViewStyle>
}

export function Readout({
  roller,
  actions,
  large = false,
  layout = 'lanes',
  style
}: ReadoutProps): React.JSX.Element {
  useWatch(roller)
  const { styles } = useStyles()
  const { result, check, notation } = roller
  if (result === null) {
    const [title, hint] = EMPTY_COPY[check.kind]
    return h(
      View,
      { accessibilityLabel: 'Result', style: [styles.readout, style] },
      h(Text, { style: styles.readoutTitle }, title),
      h(Text, { style: styles.readoutHint }, hint)
    )
  }
  const stale = result.notation !== notation
  const words = shownWords(result)
  return h(
    View,
    { accessibilityLabel: 'Result', style: [styles.readout, style] },
    h(
      View,
      { style: [styles.resultHead, stale ? styles.stale : null] },
      h(
        Text,
        {
          accessibilityLiveRegion: 'polite',
          accessibilityLabel: words ?? `Total ${result.total}`,
          style: [
            styles.total,
            large ? styles.totalMax : null,
            words === undefined ? null : styles.totalWords
          ]
        },
        words ?? result.total
      ),
      h(
        View,
        { style: styles.resultMeta },
        h(Text, { style: styles.resultNotation }, result.notation),
        h(Text, { style: styles.resultDesc }, result.description)
      ),
      actions
    ),
    words === undefined
      ? h(RollSteps, {
          records: result.records,
          ...(result.expressions === undefined ? {} : { expressions: result.expressions }),
          layout,
          style: stale ? styles.stale : undefined
        })
      : null
  )
}
