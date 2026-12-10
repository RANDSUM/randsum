// The UI gallery: every @randsum/ui part and helper, live. The parts share one
// useRoller state; the game roll, lanes text and table roller sit beside them.
import { roll as daggerheart } from '@randsum/games/daggerheart'
import { roll } from '@randsum/roller/roll'
import { describeGameRoll } from '@randsum/ui/game-roll'
import { DEFAULT_KEYS } from '@randsum/ui/keys'
import { lanesText } from '@randsum/ui/lanes-text'
import type { Preset } from '@randsum/ui/presets'
import { KeyPad } from '@randsum/ui/react/key-pad'
import { NotationField } from '@randsum/ui/react/notation-field'
import { PresetList } from '@randsum/ui/react/preset-list'
import { Readout } from '@randsum/ui/react/readout'
import { RollButton } from '@randsum/ui/react/roll-button'
import { RollSteps } from '@randsum/ui/react/roll-steps'
import { StatusLine } from '@randsum/ui/react/status-line'
import type { TableRows } from '@randsum/ui/react/table-roller'
import { TableRoller } from '@randsum/ui/react/table-roller'
import { useRoller } from '@randsum/ui/react/use-roller'
import { useState } from 'react'
import { ErrorBoundary } from '../ErrorBoundary'
import './rollers.css'

const PRESETS: readonly Preset[] = [
  { label: 'Ability score', notation: '4d6L', description: 'Drop the lowest of four' },
  { label: 'Advantage', notation: '2d20H+5', description: 'Keep the highest d20' },
  { label: 'Exploding', notation: '3d6!', description: 'Sixes roll again' }
]

const WEATHER: TableRows<{ readonly label: string; readonly value: string }> = {
  '1-5': { label: 'Storm', value: 'Travel takes twice as long' },
  '6-14': { label: 'Overcast', value: 'Nothing changes' },
  '15-19': { label: 'Clear', value: 'Gain a day of supplies' },
  '20': { label: 'Omen', value: 'Something watches from the sky' }
}

type Section = 'parts' | 'keys' | 'steps' | 'game' | 'lanes' | 'table'

function Frame({
  id,
  title,
  imports,
  children
}: {
  readonly id: Section
  readonly title: string
  readonly imports: string
  readonly children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="ui-gallery-item" aria-labelledby={`ui-gallery-${id}`}>
      <header className="ui-gallery-head">
        <h3 id={`ui-gallery-${id}`}>{title}</h3>
        <code>{imports}</code>
      </header>
      {children}
    </section>
  )
}

function Parts(): React.JSX.Element {
  const roller = useRoller({ defaultNotation: '4d6L' })
  return (
    <div className="site-rsui ui-demo-parts">
      <Frame
        id="parts"
        title="Field, Roll and status line"
        imports="notation-field · roll-button · status-line"
      >
        <div className="ui-demo-row">
          <NotationField roller={roller} className="ui-demo-grow" />
          <RollButton roller={roller} />
        </div>
        <StatusLine roller={roller} showValid />
      </Frame>
      <Frame id="keys" title="Keys and presets" imports="key-pad · preset-list">
        <KeyPad roller={roller} keys={DEFAULT_KEYS} />
        <PresetList roller={roller} presets={PRESETS} label="Presets" layout="chips" />
      </Frame>
      <Frame
        id="steps"
        title="Readout (lanes) and roll steps (stacks)"
        imports="readout · roll-steps"
      >
        <Readout roller={roller} />
        <RollSteps roller={roller} layout="stacks" />
      </Frame>
    </div>
  )
}

function GameRoll(): React.JSX.Element {
  const [result, setResult] = useState(() => daggerheart({ modifier: 2, difficulty: 13 }))
  const view = describeGameRoll('daggerheart', result)
  return (
    <Frame id="game" title="Game roll" imports="game-roll · roll-steps">
      <div className="site-rsui ui-gallery-game">
        <p className="ui-gallery-said">
          <strong>{view.title}</strong> {view.said ?? String(view.total)}
          {view.effects.length > 0
            ? ` · ${view.effects.map(effect => effect.text).join(', ')}`
            : ''}
        </p>
        <RollSteps records={view.records} className="ui-gallery-steps" />
        <button
          type="button"
          className="ui-gallery-button"
          onClick={() => setResult(daggerheart({ modifier: 2, difficulty: 13 }))}
        >
          Roll Daggerheart again
        </button>
      </div>
    </Frame>
  )
}

function LanesText(): React.JSX.Element {
  const [record, setRecord] = useState(() => roll('4d6R{1}L').rolls[0])
  const block = record === undefined ? undefined : lanesText(record)
  return (
    <Frame id="lanes" title="Lanes as text" imports="lanes-text">
      <pre className="ui-gallery-pre">
        {block === undefined
          ? 'Too wide for a phone: a bot shows its trace instead.'
          : [
              ...block.lines,
              '',
              ...block.key.map(entry => `${entry.notation}  ${entry.label}`)
            ].join('\n')}
      </pre>
      <button
        type="button"
        className="ui-gallery-button"
        onClick={() => setRecord(roll('4d6R{1}L').rolls[0])}
      >
        Roll 4d6R{'{1}'}L again
      </button>
    </Frame>
  )
}

function Table(): React.JSX.Element {
  return (
    <Frame id="table" title="Table roller (unstyled)" imports="table-roller">
      <TableRoller rows={WEATHER} showRows label="Roll the weather" className="ui-gallery-table" />
    </Frame>
  )
}

export function UiGallery(): React.JSX.Element {
  return (
    <ErrorBoundary>
      <div className="not-content ui-demo ui-gallery">
        <Parts />
        <GameRoll />
        <LanesText />
        <Table />
      </div>
    </ErrorBoundary>
  )
}
