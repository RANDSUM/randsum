// <RollsBy>: <randsum-rolls-by> for React, the "Rolls by RANDSUM" footer stamp.
import type React from 'react'
import { renderPart, useElement } from '../internal/react'
import type { RollsByVariant } from '../rolls-by'
import '../rolls-by'

export type { RollsByVariant } from '../rolls-by'

export interface RollsByProps {
  /** Where the stamp links. Defaults to https://randsum.dev. */
  readonly href?: string
  /** The link's target, such as `_blank` (which adds `rel="noopener"`). */
  readonly target?: string
  /** `outline` (the default) or `knockout`, for small sizes. */
  readonly variant?: RollsByVariant
  /** Shows only the mark, without "Rolls by". */
  readonly markOnly?: boolean
  readonly className?: string
}

export function RollsBy({ className, ...properties }: RollsByProps): React.JSX.Element {
  const { ref } = useElement<HTMLElement>(properties)
  return renderPart('randsum-rolls-by', ref, className)
}
