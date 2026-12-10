// <Scope>: <randsum-scope> for React. The parts inside it share one roller, as
// in plain HTML, so they need no `roller` prop; useRoller is the other way.
import { createElement } from 'react'
import type React from 'react'
import { detail, useElement } from '../internal/react'
import type { RollResult } from '../check'
import '../scope'

export interface ScopeProps {
  /** The notation the parts start with; a new value replaces what was typed. */
  readonly notation?: string
  readonly onChange?: (notation: string) => void
  readonly onRoll?: (result: RollResult) => void
  readonly children?: React.ReactNode
  readonly className?: string
}

export function Scope({
  onChange,
  onRoll,
  children,
  className,
  notation
}: ScopeProps): React.JSX.Element {
  // The notation goes on as a plain prop, which React sets only when it
  // changes, so a re-render never undoes what the user typed.
  const { ref } = useElement<HTMLElement>(
    {},
    {
      'randsum-change':
        onChange === undefined
          ? undefined
          : event => onChange(detail<{ readonly notation: string }>(event).notation),
      'randsum-roll': onRoll === undefined ? undefined : event => onRoll(detail<RollResult>(event))
    }
  )
  return createElement('randsum-scope', { ref, className, notation }, children)
}
