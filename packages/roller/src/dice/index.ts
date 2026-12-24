import type { NotationDoc } from '../docs/modifierDocs'

interface DiceSchema {
  readonly name: string
  readonly doc: NotationDoc
}

export const RANDSUM_DICE_SCHEMAS: readonly DiceSchema[] = [
  {
    name: 'core',
    doc: {
      key: 'xDN',
      category: 'Core',
      color: '#f2f2f3',
      colorLight: '#0f0f11',
      title: 'Core Roll',
      description: 'Roll x dice with N sides each. The foundation of every notation string.',
      displayBase: 'xDN',
      forms: [{ notation: 'xDN', note: 'Roll x dice, N sides each' }],
      examples: [
        { description: 'Roll one d20', notation: '1d20', options: { sides: 20 } },
        { description: 'Roll four d6', notation: '4d6', options: { sides: 6, quantity: 4 } },
        { description: 'Roll two d8', notation: '2d8', options: { sides: 8, quantity: 2 } }
      ]
    }
  },
  {
    name: 'percentile',
    doc: {
      key: 'd%',
      category: 'Special',
      color: '#f2f2f3',
      colorLight: '#0f0f11',
      title: 'Percentile Die',
      description: 'Shorthand for a 100-sided die. Equivalent to 1d100.',
      displayBase: 'd%',
      forms: [{ notation: 'd%', note: 'Roll 1-100' }],
      examples: [{ description: 'Roll 1-100', notation: 'd%', options: { sides: 100 } }]
    }
  },
  {
    name: 'fate',
    doc: {
      key: 'dF',
      category: 'Special',
      color: '#f2f2f3',
      colorLight: '#0f0f11',
      title: 'Fate / Fudge Die',
      description: 'Fate dice show -1, 0, or +1. dF.2 is the extended Fudge variant (-2 to +2).',
      displayBase: 'dF',
      forms: [
        { notation: 'dF', note: 'Fate Core die: -1, 0, or +1' },
        { notation: 'dF.2', note: 'Extended Fudge die: -2 to +2' }
      ],
      examples: [
        {
          description: 'Fate Core: four Fate dice (-4 to +4)',
          notation: '4dF',
          options: { sides: [-1, 0, 1], quantity: 4 }
        },
        {
          description: 'Extended Fudge die (-2 to +2)',
          notation: 'dF.2',
          options: { sides: [-2, -1, 0, 1, 2] }
        }
      ]
    }
  },
  {
    name: 'coin',
    doc: {
      key: 'dc',
      category: 'Special',
      color: '#f2f2f3',
      colorLight: '#0f0f11',
      title: 'Coin',
      description:
        'A coin: tails is 0 and heads is 1, so Ndc totals the heads. A call, c or cN, counts the coins showing N.',
      displayBase: 'dc',
      forms: [
        { notation: 'Ndc', note: 'Flip N coins; the total is the heads' },
        { notation: 'Ndcc1', note: 'Count the heads (c0 counts tails)' }
      ],
      examples: [
        { description: 'Flip four coins', notation: '4dc', options: { sides: [0, 1], quantity: 4 } }
      ]
    }
  },
  {
    name: 'zeroBias',
    doc: {
      key: 'zN',
      category: 'Special',
      color: '#f2f2f3',
      colorLight: '#0f0f11',
      title: 'Zero-Bias Die',
      description: 'A zero-indexed die that rolls 0 through N-1 instead of 1 through N.',
      displayBase: 'zN',
      forms: [{ notation: 'zN', note: 'Roll 0 to N-1' }],
      examples: [
        {
          description: 'Roll 0-5 instead of 1-6',
          notation: 'z6',
          options: { sides: [0, 1, 2, 3, 4, 5] }
        }
      ]
    }
  },
  {
    name: 'geometric',
    doc: {
      key: 'gN',
      category: 'Special',
      color: '#f2f2f3',
      colorLight: '#0f0f11',
      title: 'Geometric Die',
      description:
        'Roll an N-sided die, and roll it again each time it shows N. Total is the sum of every roll. Takes total modifiers only (+, -, *, //, %).',
      displayBase: 'gN',
      forms: [{ notation: 'gN', note: 'Roll again on the maximum; sum every roll' }],
      examples: [{ description: 'Geometric d6: roll again on each 6', notation: 'g6' }]
    }
  },
  {
    name: 'draw',
    doc: {
      key: 'DDN',
      category: 'Special',
      color: '#f2f2f3',
      colorLight: '#0f0f11',
      title: 'Draw Die',
      description: 'Draw dice from a pool without replacement — each value can only appear once.',
      displayBase: 'DDN',
      forms: [{ notation: 'xDDN', note: 'Draw x unique values from 1-N' }],
      examples: [{ description: 'Draw 3 unique values from 1-6', notation: '3DD6' }]
    }
  },
  {
    name: 'customFaces',
    doc: {
      key: 'd{...}',
      category: 'Special',
      color: '#f2f2f3',
      colorLight: '#0f0f11',
      title: 'Custom Faces Die',
      description: 'A die with custom face values. Faces can be any values.',
      displayBase: 'd{...}',
      forms: [{ notation: 'd{a,b,c,...}', note: 'Comma-separated list of face values' }],
      examples: [
        { description: 'Weighted custom die', notation: 'd{1,2,2,3,3,4}' },
        {
          description: 'Coin flip (heads/tails)',
          notation: 'd{H,T}',
          options: { sides: ['H', 'T'] }
        }
      ]
    }
  }
]
