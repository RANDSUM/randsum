import { RANDSUM_DICE_SCHEMAS } from '../dice/index'
import { MODIFIER_NOTATION_DOCS } from './modifierDocData'
import type { ModifierCategory } from '../notation/tokenize'
import type { RollOptions } from '../notation/types'

export type { ModifierCategory }

export interface NotationDoc {
  readonly key: string
  readonly category: ModifierCategory
  readonly title: string
  readonly description: string
  readonly displayBase: string
  readonly color: string
  readonly colorLight: string
  readonly forms: readonly {
    readonly notation: string
    readonly note: string
  }[]
  readonly comparisons?: readonly {
    readonly operator: string
    readonly note: string
  }[]
  readonly examples: readonly {
    readonly description: string
    readonly notation: string
    readonly options?: RollOptions<string | number>
  }[]
}

const diceEntries: readonly [string, NotationDoc][] = RANDSUM_DICE_SCHEMAS.map(schema => [
  schema.doc.key,
  schema.doc
])

const modifierEntries: readonly [string, NotationDoc][] = MODIFIER_NOTATION_DOCS.map(
  doc => [doc.key, doc] as [string, NotationDoc]
)

// Notation that is neither a die nor a modifier: the parser directive and the
// metadata feature (RDN glossary). `tokenize` emits these keys, so they need docs
// for the token overlay to colour them; they stay out of MODIFIER_DOCS / DICE_DOCS.
const syntaxDocs: readonly NotationDoc[] = [
  {
    key: 'xN',
    category: 'Special',
    color: '#a3a3aa',
    colorLight: '#63636a',
    title: 'Repeat',
    description:
      'Evaluate the whole expression N times, each with its own pool and total. Resolved at parse time.',
    displayBase: 'xN',
    forms: [{ notation: '4d6Lx6', note: 'Repeat the preceding expression N times' }],
    examples: [{ description: 'Six ability scores', notation: '4d6Lx6' }]
  },
  {
    key: '( )',
    category: 'Special',
    color: '#a3a3aa',
    colorLight: '#63636a',
    title: 'Parentheses',
    description: 'Group arithmetic so it is evaluated first.',
    displayBase: '( )',
    forms: [{ notation: '(1d8+4)*2', note: 'Add 4 to the roll, then double it' }],
    examples: [{ description: 'Double a roll plus 4', notation: '(1d8+4)*2' }]
  },
  {
    key: '{ , }',
    category: 'Special',
    color: '#a3a3aa',
    colorLight: '#63636a',
    title: 'Pool Group',
    description:
      'Roll several expressions and treat each total as one value, so Keep, Drop and Count act on whole rolls.',
    displayBase: '{ , }',
    forms: [{ notation: '{4d6,3d8}K', note: 'Keep the higher of two totals' }],
    examples: [{ description: 'Keep the better of 4d6 and 3d8', notation: '{4d6,3d8}K' }]
  },
  {
    key: 'label',
    category: 'Special',
    color: '#a3a3aa',
    colorLight: '#63636a',
    title: 'Annotation',
    description: 'Attach a label to an expression. Annotations never change the roll.',
    displayBase: '[text]',
    forms: [{ notation: '2d6[fire]', note: 'Label the expression; the text is display-only' }],
    examples: [{ description: 'Label fire damage', notation: '2d6+3[fire]' }]
  }
]

const syntaxEntries: readonly [string, NotationDoc][] = syntaxDocs.map(doc => [doc.key, doc])

export const NOTATION_DOCS: Readonly<Record<string, NotationDoc>> = Object.freeze(
  Object.fromEntries([...diceEntries, ...modifierEntries, ...syntaxEntries])
)

export const MODIFIER_DOCS: Readonly<Record<string, NotationDoc>> = Object.freeze(
  Object.fromEntries(modifierEntries)
)

export const DICE_DOCS: Readonly<Record<string, NotationDoc>> = Object.freeze(
  Object.fromEntries(diceEntries)
)
