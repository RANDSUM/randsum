import type { NotationDoc } from './modifierDocs'

/**
 * Static documentation for every modifier notation surface.
 *
 * This is **pure data** — no schema logic, no dice-pool behavior, no roll engine.
 * It is the single source the `./docs` subpath derives from. Keeping it separate
 * from the `notation/definitions` schemas is deliberate: the tokenize/validate/
 * parse path imports those schemas, and co-locating this heavy doc data on them
 * would leak it into `dist/tokenize.js`.
 *
 * Docs are grouped per modifier (mirroring RANDSUM_MODIFIERS). Most modifiers own
 * a single surface; a few own several (`drop` → L/H/D{..}, `keep` → K/KL/KM,
 * `reroll` → R{..}/ro{..}, `explodeSequence` → !s{..}/!i/!r), and `count` owns
 * the whole count family (`#{..}`, `S{..}`, `F{..}`, `ms{..}`).
 */

export const capDocs: readonly NotationDoc[] = [
  {
    key: 'C{..}',
    category: 'Clamp',
    color: '#47d6cf',
    colorLight: '#00807b',
    title: 'Cap',
    description:
      'Clamp individual die values to a range — dice outside the boundary are moved to it.',
    displayBase: 'C{..}',
    forms: [{ notation: 'C{...}', note: 'Comma-separate multiple conditions' }],
    comparisons: [
      { operator: 'n', note: 'max cap: no result exceeds n' },
      { operator: '>n', note: 'cap: clamp anything above n down to n' },
      { operator: '>=n', note: 'cap: clamp n and above down to n' },
      { operator: '<n', note: 'floor: clamp anything below n up to n' },
      { operator: '<=n', note: 'floor: clamp n and below up to n' }
    ],
    examples: [
      {
        description: 'Cap rolls: nothing exceeds 5',
        notation: '4d6C{>5}',
        options: { sides: 6, quantity: 4, modifiers: { cap: { greaterThan: 5 } } }
      },
      {
        description: 'Clamp rolls to [3, 18]',
        notation: '4d20C{<3,>18}',
        options: { sides: 20, quantity: 4, modifiers: { cap: { lessThan: 3, greaterThan: 18 } } }
      }
    ]
  }
]

export const replaceDocs: readonly NotationDoc[] = [
  {
    key: 'V{..}',
    category: 'Map',
    color: '#6fc8ff',
    colorLight: '#0070b0',
    title: 'Replace',
    description: 'Replace dice showing specific values with a new value.',
    displayBase: 'V{..}',
    forms: [{ notation: 'V{...}', note: 'Comma-separate multiple rules' }],
    comparisons: [
      { operator: 'n=y', note: 'replace exact match n with y' },
      { operator: '>n=y', note: 'replace anything above n with y' },
      { operator: '>=n=y', note: 'replace n or higher with y' },
      { operator: '<n=y', note: 'replace anything below n with y' },
      { operator: '<=n=y', note: 'replace n or lower with y' }
    ],
    examples: [
      {
        description: 'Replace 1s with 2',
        notation: '4d6V{1=2}',
        options: { sides: 6, quantity: 4, modifiers: { replace: { from: 1, to: 2 } } }
      },
      {
        description: 'Cap 19s and 20s to 20',
        notation: '4d20V{>18=20}',
        options: {
          sides: 20,
          quantity: 4,
          modifiers: { replace: { from: { greaterThan: 18 }, to: 20 } }
        }
      },
      {
        description: 'Replace multiple',
        notation: '4d6V{1=2,6=5}',
        options: {
          sides: 6,
          quantity: 4,
          modifiers: {
            replace: [
              { from: 1, to: 2 },
              { from: 6, to: 5 }
            ]
          }
        }
      }
    ]
  }
]

export const rerollDocs: readonly NotationDoc[] = [
  {
    key: 'R{..}',
    category: 'Substitute',
    color: '#6fc8ff',
    colorLight: '#0070b0',
    title: 'Reroll',
    description:
      'Reroll dice that match a condition. The new result stands (may reroll again if still matching).',
    displayBase: 'R{..}',
    forms: [
      { notation: 'R{...}', note: 'Reroll until result no longer matches' },
      { notation: 'R{...}(d)', note: 'Reroll at most d dice' }
    ],
    comparisons: [
      { operator: 'n', note: 'reroll dice showing exactly n' },
      { operator: '>n', note: 'reroll dice showing more than n' },
      { operator: '>=n', note: 'reroll dice showing n or more' },
      { operator: '<n', note: 'reroll dice showing less than n' },
      { operator: '<=n', note: 'reroll dice showing n or less' }
    ],
    examples: [
      {
        description: 'Reroll any 1s',
        notation: '4d6R{1}',
        options: { sides: 6, quantity: 4, modifiers: { reroll: { exact: [1] } } }
      },
      {
        description: 'Reroll results under 3',
        notation: '2d10R{<3}',
        options: { sides: 10, quantity: 2, modifiers: { reroll: { lessThan: 3 } } }
      },
      {
        description: 'Reroll under 3, at most 2 dice',
        notation: '4d6R{<3}2',
        options: { sides: 6, quantity: 4, modifiers: { reroll: { lessThan: 3, max: 2 } } }
      }
    ]
  },
  {
    key: 'ro{..}',
    category: 'Substitute',
    color: '#6fc8ff',
    colorLight: '#0070b0',
    title: 'Reroll Once',
    description:
      'Reroll each die matching a condition once and keep the new result, even if it matches again.',
    displayBase: 'ro{..}',
    forms: [{ notation: 'ro{...}', note: 'Reroll each matching die once' }],
    comparisons: [
      { operator: 'n', note: 'reroll dice showing exactly n' },
      { operator: '>n', note: 'reroll dice showing more than n' },
      { operator: '>=n', note: 'reroll dice showing n or more' },
      { operator: '<n', note: 'reroll dice showing less than n' },
      { operator: '<=n', note: 'reroll dice showing n or less' }
    ],
    examples: [
      {
        description: 'Reroll 1s once',
        notation: '4d6ro{1}',
        options: { sides: 6, quantity: 4, modifiers: { reroll: { exact: [1], once: true } } }
      },
      {
        description: 'Reroll under 3 once',
        notation: '2d10ro{<3}',
        options: { sides: 10, quantity: 2, modifiers: { reroll: { lessThan: 3, once: true } } }
      }
    ]
  }
]

export const explodeDocs: readonly NotationDoc[] = [
  {
    key: '!',
    category: 'Generate',
    color: '#e1b75c',
    colorLight: '#8d6000',
    title: 'Explode',
    description:
      'Each die showing its maximum value adds another die, and each new die that also explodes adds another (up to 1000 per die).',
    displayBase: '!',
    forms: [
      { notation: '!', note: 'Explode on max value' },
      { notation: '!{condition}', note: 'Explode on condition match' }
    ],
    comparisons: [
      { operator: 'n', note: 'explode on exactly n' },
      { operator: '>n', note: 'explode on more than n' },
      { operator: '>=n', note: 'explode on n or more' },
      { operator: '<n', note: 'explode on less than n' },
      { operator: '<=n', note: 'explode on n or less' }
    ],
    examples: [
      {
        description: 'Roll 3d6; any 6 adds another d6',
        notation: '3d6!',
        options: { sides: 6, quantity: 3, modifiers: { explode: true } }
      },
      { description: 'Roll 4d6, drop lowest, then explode', notation: '4d6L!' },
      {
        description: 'Roll 3d10; explode on 8 or higher',
        notation: '3d10!{>=8}',
        options: { sides: 10, quantity: 3, modifiers: { explode: { greaterThanOrEqual: 8 } } }
      },
      { description: 'Roll 5d10; explode only on 10', notation: '5d10!{=10}' }
    ]
  }
]

export const compoundDocs: readonly NotationDoc[] = [
  {
    key: '!!',
    category: 'Accumulate',
    color: '#e1b75c',
    colorLight: '#8d6000',
    title: 'Compound Explode',
    description:
      'Like explode, but extra rolls add to the triggering die rather than creating new dice.',
    displayBase: '!!',
    forms: [
      { notation: '!!(n)', note: 'Compound up to n times (default: until a roll misses)' },
      { notation: '!!0', note: 'Unlimited depth (capped at 1000)' },
      { notation: '!!{condition}', note: 'Compound on condition match' }
    ],
    comparisons: [
      { operator: 'n', note: 'compound on exactly n' },
      { operator: '>n', note: 'compound on more than n' },
      { operator: '>=n', note: 'compound on n or more' },
      { operator: '<n', note: 'compound on less than n' },
      { operator: '<=n', note: 'compound on n or less' }
    ],
    examples: [
      {
        description: 'Roll 3d6; 6s add to themselves',
        notation: '3d6!!',
        options: { sides: 6, quantity: 3, modifiers: { compound: true } }
      },
      { description: 'Roll 1d8, compound up to 5 times', notation: '1d8!!5' },
      {
        description: 'Roll 5d10; compound on 8 or higher',
        notation: '5d10!!{>=8}',
        options: { sides: 10, quantity: 5, modifiers: { compound: { greaterThanOrEqual: 8 } } }
      }
    ]
  }
]

export const penetrateDocs: readonly NotationDoc[] = [
  {
    key: '!p',
    category: 'Accumulate',
    color: '#e1b75c',
    colorLight: '#8d6000',
    title: 'Penetrating Explode',
    description:
      'Like explode, but each subsequent explosion subtracts 1 from the result (Hackmaster-style).',
    displayBase: '!p',
    forms: [
      { notation: '!p(n)', note: 'Penetrate up to n times (default: until a roll misses)' },
      { notation: '!p0', note: 'Unlimited depth (capped at 1000)' },
      { notation: '!p{condition}', note: 'Penetrate on condition match' }
    ],
    comparisons: [
      { operator: 'n', note: 'penetrate on exactly n' },
      { operator: '>n', note: 'penetrate on more than n' },
      { operator: '>=n', note: 'penetrate on n or more' },
      { operator: '<n', note: 'penetrate on less than n' },
      { operator: '<=n', note: 'penetrate on n or less' }
    ],
    examples: [
      {
        description: 'Roll 1d6; max penetrates with -1 per chain',
        notation: '1d6!p',
        options: { sides: 6, modifiers: { penetrate: true } }
      },
      { description: 'Penetrate, then drop lowest', notation: '2d6!pL' },
      {
        description: 'Roll 5d10; penetrate on 8 or higher',
        notation: '5d10!p{>=8}',
        options: { sides: 10, quantity: 5, modifiers: { penetrate: { greaterThanOrEqual: 8 } } }
      }
    ]
  }
]

export const explodeSequenceDocs: readonly NotationDoc[] = [
  {
    key: '!s{..}',
    category: 'Generate',
    color: '#e1b75c',
    colorLight: '#8d6000',
    title: 'Explode Sequence',
    description:
      'On max, re-roll with the next die size in a custom sequence rather than reusing the same die.',
    displayBase: '!s{..}',
    forms: [{ notation: '!s{N1,N2,...}', note: 'Step through die sizes on each explosion' }],
    examples: [
      {
        description: 'Explode through d4, d6, d8, d10',
        notation: '1d4!s{4,6,8,10}',
        options: { sides: 4, modifiers: { explodeSequence: [4, 6, 8, 10] } }
      },
      {
        description: 'Explode to d8, then d12',
        notation: '1d6!s{8,12}',
        options: { sides: 6, modifiers: { explodeSequence: [8, 12] } }
      }
    ]
  },
  {
    key: '!i',
    category: 'Generate',
    color: '#e1b75c',
    colorLight: '#8d6000',
    title: 'Inflation',
    description:
      'Explode upward through the standard dice larger than this one (4, 6, 8, 10, 12, 20, 100). Sugar for Explode Sequence going up.',
    displayBase: '!i',
    forms: [{ notation: '!i', note: 'Inflate through standard dice sizes' }],
    examples: [
      {
        description: 'Explode d4 through d6, d8, d10, d12, d20, d100',
        notation: '1d4!i',
        options: { sides: 4, modifiers: { explodeSequence: [6, 8, 10, 12, 20, 100] } }
      }
    ]
  },
  {
    key: '!r',
    category: 'Generate',
    color: '#e1b75c',
    colorLight: '#8d6000',
    title: 'Reduction',
    description:
      'Explode downward through the standard dice smaller than this one (100, 20, 12, 10, 8, 6, 4). Sugar for Explode Sequence going down.',
    displayBase: '!r',
    forms: [{ notation: '!r', note: 'Reduce through standard dice sizes' }],
    examples: [
      {
        description: 'Explode d20 through d12, d10, d8, d6, d4',
        notation: '1d20!r',
        options: { sides: 20, modifiers: { explodeSequence: [12, 10, 8, 6, 4] } }
      }
    ]
  }
]

export const explodeOnceDocs: readonly NotationDoc[] = [
  {
    key: '!o',
    category: 'Generate',
    color: '#e1b75c',
    colorLight: '#8d6000',
    title: 'Explode Once',
    description:
      'Each die showing its maximum value adds one new die, and the new dice never explode.',
    displayBase: '!o',
    forms: [
      { notation: '!o', note: 'Explode once on max value' },
      { notation: '!o{condition}', note: 'Explode once on condition match' },
      { notation: 'xo', note: 'Alternative spelling of !o' }
    ],
    comparisons: [
      { operator: 'n', note: 'explode once on exactly n' },
      { operator: '>n', note: 'explode once on more than n' },
      { operator: '>=n', note: 'explode once on n or more' },
      { operator: '<n', note: 'explode once on less than n' },
      { operator: '<=n', note: 'explode once on n or less' }
    ],
    examples: [
      {
        description: 'Roll 4d6; each 6 adds one d6',
        notation: '4d6!o',
        options: { sides: 6, quantity: 4, modifiers: { explodeOnce: true } }
      }
    ]
  }
]

export const explodeLimitDocs: readonly NotationDoc[] = [
  {
    key: '!N',
    category: 'Generate',
    color: '#e1b75c',
    colorLight: '#8d6000',
    title: 'Explode Limit',
    description: 'Explode as ! does, chains included, until N new dice have joined the pool.',
    displayBase: '!N',
    forms: [
      { notation: '!N', note: 'Explode on max value, at most N new dice' },
      { notation: '!N{condition}', note: 'Explode on condition match, at most N new dice' },
      { notation: 'xN=n', note: 'Alternative spelling of !N{=n}' }
    ],
    comparisons: [
      { operator: 'n', note: 'explode on exactly n' },
      { operator: '>n', note: 'explode on more than n' },
      { operator: '>=n', note: 'explode on n or more' },
      { operator: '<n', note: 'explode on less than n' },
      { operator: '<=n', note: 'explode on n or less' }
    ],
    examples: [
      {
        description: 'Roll 4d6; explode, adding at most 2 dice',
        notation: '4d6!2',
        options: { sides: 6, quantity: 4, modifiers: { explodeLimit: { limit: 2 } } }
      }
    ]
  }
]

export const wildDieDocs: readonly NotationDoc[] = [
  {
    key: 'W',
    category: 'Dispatch',
    color: '#a3a3aa',
    colorLight: '#63636a',
    title: 'Wild Die',
    description:
      'D6 System wild die: compound-explode on max, drop wild die and highest on 1, no effect otherwise. A macro that dispatches to multiple primitives based on runtime state.',
    displayBase: 'W',
    forms: [{ notation: 'W', note: 'Apply wild die rule' }],
    examples: [
      {
        description: 'D6 System with wild die',
        notation: '5d6W',
        options: { sides: 6, quantity: 5, modifiers: { wildDie: true } }
      }
    ]
  }
]

export const uniqueDocs: readonly NotationDoc[] = [
  {
    key: 'U',
    category: 'Substitute',
    color: '#6fc8ff',
    colorLight: '#0070b0',
    title: 'Unique',
    description: 'Force all dice in the pool to show different values by rerolling duplicates.',
    displayBase: 'U',
    forms: [{ notation: 'U({..})', note: 'All unique; optional exceptions list' }],
    examples: [
      {
        description: 'Roll 4d20, no duplicate results',
        notation: '4d20U',
        options: { sides: 20, quantity: 4, modifiers: { unique: true } }
      },
      {
        description: 'Unique except 1s may repeat',
        notation: '4d6U{1}',
        options: { sides: 6, quantity: 4, modifiers: { unique: { notUnique: [1] } } }
      }
    ]
  }
]

export const dropDocs: readonly NotationDoc[] = [
  {
    key: 'L',
    category: 'Filter',
    color: '#ff9d9e',
    colorLight: '#ab4046',
    title: 'Drop Lowest',
    description: 'Remove the lowest-valued dice from the pool before summing.',
    displayBase: 'L',
    forms: [{ notation: 'L(n)', note: 'Drop n lowest (default: 1)' }],
    examples: [
      {
        description: 'Roll 4d6, drop lowest (ability scores)',
        notation: '4d6L',
        options: { sides: 6, quantity: 4, modifiers: { drop: { lowest: 1 } } }
      },
      {
        description: 'Roll 5d6, drop 2 lowest',
        notation: '5d6L2',
        options: { sides: 6, quantity: 5, modifiers: { drop: { lowest: 2 } } }
      }
    ]
  },
  {
    key: 'H',
    category: 'Filter',
    color: '#ff9d9e',
    colorLight: '#ab4046',
    title: 'Drop Highest',
    description: 'Remove the highest-valued dice from the pool before summing.',
    displayBase: 'H',
    forms: [{ notation: 'H(n)', note: 'Drop n highest (default: 1)' }],
    examples: [
      {
        description: 'Roll 2d20, drop highest (disadvantage)',
        notation: '2d20H',
        options: { sides: 20, quantity: 2, modifiers: { drop: { highest: 1 } } }
      },
      {
        description: 'Roll 4d6, drop highest',
        notation: '4d6H',
        options: { sides: 6, quantity: 4, modifiers: { drop: { highest: 1 } } }
      }
    ]
  },
  {
    key: 'D{..}',
    category: 'Filter',
    color: '#ff9d9e',
    colorLight: '#ab4046',
    title: 'Drop by Condition',
    description:
      'Drop any dice matching a condition — more flexible than L/H for arbitrary thresholds.',
    displayBase: 'D{..}',
    forms: [{ notation: 'D{...}', note: 'Comma-separate multiple conditions' }],
    comparisons: [
      { operator: 'n', note: 'drop dice showing exactly n' },
      { operator: '>n', note: 'drop dice showing more than n' },
      { operator: '>=n', note: 'drop dice showing n or more' },
      { operator: '<n', note: 'drop dice showing less than n' },
      { operator: '<=n', note: 'drop dice showing n or less' }
    ],
    examples: [
      {
        description: 'Drop all 1s',
        notation: '4d6D{1}',
        options: { sides: 6, quantity: 4, modifiers: { drop: { exact: [1] } } }
      },
      {
        description: 'Drop all 5s and above',
        notation: '4d6D{>=5}',
        options: { sides: 6, quantity: 4, modifiers: { drop: { greaterThanOrEqual: 5 } } }
      },
      { description: 'Drop any result of 2 or lower', notation: '4d6D{<=2}' },
      { description: 'Drop multiple', notation: '4d6D{1,6}' }
    ]
  }
]

export const keepDocs: readonly NotationDoc[] = [
  {
    key: 'K',
    category: 'Filter',
    color: '#ff9d9e',
    colorLight: '#ab4046',
    title: 'Keep Highest',
    description: 'Keep only the n highest-valued dice; discard the rest.',
    displayBase: 'K',
    forms: [{ notation: 'K(n)', note: 'Keep n highest (default: 1)' }],
    examples: [
      {
        description: 'Roll 2d20, keep highest (advantage)',
        notation: '2d20K',
        options: { sides: 20, quantity: 2, modifiers: { keep: { highest: 1 } } }
      },
      {
        description: 'Roll 4d6, keep highest 3',
        notation: '4d6K3',
        options: { sides: 6, quantity: 4, modifiers: { keep: { highest: 3 } } }
      }
    ]
  },
  {
    key: 'KL',
    category: 'Filter',
    color: '#ff9d9e',
    colorLight: '#ab4046',
    title: 'Keep Lowest',
    description: 'Keep only the n lowest-valued dice; discard the rest.',
    displayBase: 'KL',
    forms: [{ notation: 'KL(n)', note: 'Keep n lowest (default: 1)' }],
    examples: [
      {
        description: 'Roll 2d20, keep lowest (disadvantage)',
        notation: '2d20KL',
        options: { sides: 20, quantity: 2, modifiers: { keep: { lowest: 1 } } }
      },
      {
        description: 'Roll 4d6, keep 2 lowest',
        notation: '4d6KL2',
        options: { sides: 6, quantity: 4, modifiers: { keep: { lowest: 2 } } }
      }
    ]
  },
  {
    key: 'KM',
    category: 'Filter',
    color: '#ff9d9e',
    colorLight: '#ab4046',
    title: 'Keep Middle',
    description:
      'Keep N dice closest to the middle of the pool by dropping equal numbers from both ends. Sugar for Drop lowest + Drop highest.',
    displayBase: 'KM',
    forms: [{ notation: 'KM(n)', note: 'Drop n from each end (default: 1)' }],
    examples: [
      { description: 'Keep the middle 3 of 7 dice', notation: '7d6KM2' },
      {
        description: 'Keep middle 2',
        notation: '4d6KM',
        options: { sides: 6, quantity: 4, modifiers: { drop: { lowest: 1, highest: 1 } } }
      }
    ]
  }
]

export const countDocs: readonly NotationDoc[] = [
  {
    key: '#{..}',
    category: 'Reinterpret',
    color: '#bdb0ff',
    colorLight: '#6a57b3',
    title: 'Count',
    description:
      'Count dice matching comparison conditions instead of summing values. More powerful than S{}/F{} sugar.',
    displayBase: '#{..}',
    comparisons: [
      { operator: '>=n', note: 'count dice showing n or more' },
      { operator: '>n', note: 'count dice showing more than n' },
      { operator: '<n', note: 'count dice showing less than n' },
      { operator: '<=n', note: 'count dice showing n or less' },
      { operator: '=n', note: 'count dice showing exactly n' }
    ],
    forms: [{ notation: '#{...}', note: 'Comma-separate multiple conditions' }],
    examples: [
      {
        description: 'Count dice >= 7',
        notation: '5d10#{>=7}',
        options: { sides: 10, quantity: 5, modifiers: { count: { greaterThanOrEqual: 7 } } }
      },
      {
        description: 'Count >3, deduct <1',
        notation: '5d10#{>3,<1}',
        options: {
          sides: 10,
          quantity: 5,
          modifiers: { count: { greaterThan: 3, lessThan: 1, deduct: true } }
        }
      }
    ]
  },
  {
    key: 'S{..}',
    category: 'Reinterpret',
    color: '#bdb0ff',
    colorLight: '#6a57b3',
    title: 'Count Successes',
    description:
      'Count dice that meet a threshold instead of summing values — used in dice pool systems.',
    displayBase: 'S{..}',
    forms: [
      { notation: 'S{n}', note: 'Single success threshold' },
      { notation: 'S{n,b}', note: 'Threshold + botch threshold' }
    ],
    examples: [
      {
        description: 'Count dice that rolled 7 or higher',
        notation: '5d10S{7}',
        options: { sides: 10, quantity: 5, modifiers: { count: { greaterThanOrEqual: 7 } } }
      },
      {
        description: 'Successes ≥ 7, subtract botches ≤ 1',
        notation: '5d10S{7,1}',
        options: {
          sides: 10,
          quantity: 5,
          modifiers: { count: { greaterThanOrEqual: 7, lessThanOrEqual: 1, deduct: true } }
        }
      }
    ]
  },
  {
    key: 'F{..}',
    category: 'Reinterpret',
    color: '#bdb0ff',
    colorLight: '#6a57b3',
    title: 'Count Failures',
    description:
      'Count dice at or below a threshold instead of summing values. Sugar for Count with lessThanOrEqual.',
    displayBase: 'F{..}',
    forms: [{ notation: 'F{N}', note: 'Count failures <= N' }],
    examples: [
      {
        description: 'Count dice <= 3',
        notation: '5d10F{3}',
        options: { sides: 10, quantity: 5, modifiers: { count: { lessThanOrEqual: 3 } } }
      }
    ]
  },
  {
    key: 'ms{..}',
    category: 'Scale',
    color: '#8bd28d',
    colorLight: '#267d30',
    title: 'Margin of Success',
    description:
      'Subtract a target number from the total to get the margin of success or failure. Sugar for Minus N.',
    displayBase: 'ms{..}',
    forms: [{ notation: 'ms{N}', note: 'Subtract N from total' }],
    examples: [
      {
        description: 'Margin of success vs DC 15',
        notation: '1d20ms{15}',
        options: { sides: 20, modifiers: { minus: 15 } }
      }
    ]
  }
]

export const subtractFailuresDocs: readonly NotationDoc[] = [
  {
    key: 'sf{..}',
    category: 'Reinterpret',
    color: '#bdb0ff',
    colorLight: '#6a57b3',
    title: 'Subtract Failures',
    description:
      'Dice matching the conditions are failures and count as their negative value: the total is the other dice less the failures.',
    displayBase: 'sf{..}',
    forms: [
      { notation: 'sf{...}', note: 'Comma-separate multiple conditions' },
      { notation: 'sf', note: 'Alternative spelling: failures are the lowest face' }
    ],
    comparisons: [
      { operator: 'n', note: 'a failure shows exactly n' },
      { operator: '>n', note: 'a failure shows more than n' },
      { operator: '>=n', note: 'a failure shows n or more' },
      { operator: '<n', note: 'a failure shows less than n' },
      { operator: '<=n', note: 'a failure shows n or less' }
    ],
    examples: [
      {
        description: 'Roll 3d6; dice under 3 subtract their value',
        notation: '3d6sf{<3}',
        options: { sides: 6, quantity: 3, modifiers: { subtractFailures: { lessThan: 3 } } }
      }
    ]
  }
]

export const deductFailuresDocs: readonly NotationDoc[] = [
  {
    key: 'df{..}',
    category: 'Reinterpret',
    color: '#bdb0ff',
    colorLight: '#6a57b3',
    title: 'Deduct Failures',
    description:
      'Dice matching the conditions are failures and count as -1 in place of their value.',
    displayBase: 'df{..}',
    forms: [
      { notation: 'df{...}', note: 'Comma-separate multiple conditions' },
      { notation: 'df', note: 'Alternative spelling: failures are the lowest face' }
    ],
    comparisons: [
      { operator: 'n', note: 'a failure shows exactly n' },
      { operator: '>n', note: 'a failure shows more than n' },
      { operator: '>=n', note: 'a failure shows n or more' },
      { operator: '<n', note: 'a failure shows less than n' },
      { operator: '<=n', note: 'a failure shows n or less' }
    ],
    examples: [
      {
        description: 'Roll 4d6; each 1 counts as -1',
        notation: '4d6df{=1}',
        options: { sides: 6, quantity: 4, modifiers: { deductFailures: { exact: [1] } } }
      }
    ]
  }
]

export const multiplyDocs: readonly NotationDoc[] = [
  {
    key: '*',
    category: 'Scale',
    color: '#8bd28d',
    colorLight: '#267d30',
    title: 'Multiply Dice',
    description: 'Multiply the total where it is written: before a later +, after an earlier one.',
    displayBase: '*',
    forms: [{ notation: '*n', note: 'Multiply the total so far by n' }],
    examples: [
      { description: '(roll × 2) + 3', notation: '2d6*2+3' },
      {
        description: 'Triple the dice sum',
        notation: '4d6*3',
        options: { sides: 6, quantity: 4, modifiers: { multiply: 3 } }
      }
    ]
  }
]

export const plusDocs: readonly NotationDoc[] = [
  {
    key: '+',
    category: 'Scale',
    color: '#8bd28d',
    colorLight: '#267d30',
    title: 'Add',
    description: 'Add a fixed number to the total after all dice are rolled.',
    displayBase: '+',
    forms: [{ notation: '+n', note: 'Add n to total' }],
    examples: [
      {
        description: 'Roll 1d20, add 5',
        notation: '1d20+5',
        options: { sides: 20, modifiers: { plus: 5 } }
      },
      {
        description: 'Roll 2d6, add 3',
        notation: '2d6+3',
        options: { sides: 6, quantity: 2, modifiers: { plus: 3 } }
      }
    ]
  }
]

export const minusDocs: readonly NotationDoc[] = [
  {
    key: '-',
    category: 'Scale',
    color: '#8bd28d',
    colorLight: '#267d30',
    title: 'Subtract',
    description: 'Subtract a fixed number from the total after all dice are rolled.',
    displayBase: '−',
    forms: [{ notation: '-n', note: 'Subtract n from total' }],
    examples: [
      {
        description: 'Roll 1d20, subtract 2',
        notation: '1d20-2',
        options: { sides: 20, modifiers: { minus: 2 } }
      },
      {
        description: 'Drop lowest, subtract 1',
        notation: '4d6L-1',
        options: { sides: 6, quantity: 4, modifiers: { drop: { lowest: 1 }, minus: 1 } }
      }
    ]
  }
]

export const marginBelowDocs: readonly NotationDoc[] = [
  {
    key: 'ms{<..}',
    category: 'Scale',
    color: '#8bd28d',
    colorLight: '#267d30',
    title: 'Margin Below',
    description: 'The total becomes N less the total: how far below the target the roll landed.',
    displayBase: 'ms{<..}',
    forms: [
      { notation: 'ms{<n}', note: 'n less the total' },
      { notation: 'ms<N', note: 'Alternative spelling of ms{<N}' }
    ],
    examples: [
      {
        description: 'How far under 15 a d20 lands',
        notation: '1d20ms{<15}',
        options: { sides: 20, modifiers: { marginBelow: 15 } }
      }
    ]
  }
]

export const integerDivideDocs: readonly NotationDoc[] = [
  {
    key: '//',
    category: 'Scale',
    color: '#8bd28d',
    colorLight: '#267d30',
    title: 'Integer Divide',
    description: 'Divide the total by a number and drop the remainder (rounds toward zero).',
    displayBase: '//',
    forms: [{ notation: '//n', note: 'Divide total by n, drop the remainder' }],
    examples: [
      {
        description: 'Roll 2d6, halve (drop the remainder)',
        notation: '2d6//2',
        options: { sides: 6, quantity: 2, modifiers: { integerDivide: 2 } }
      },
      {
        description: 'Drop lowest, then divide by 3',
        notation: '4d6L//3',
        options: { sides: 6, quantity: 4, modifiers: { drop: { lowest: 1 }, integerDivide: 3 } }
      }
    ]
  }
]

export const moduloDocs: readonly NotationDoc[] = [
  {
    key: '%',
    category: 'Scale',
    color: '#8bd28d',
    colorLight: '#267d30',
    title: 'Modulo',
    description: 'Take the remainder after dividing the total by a number.',
    displayBase: '%',
    forms: [{ notation: '%n', note: 'Total modulo n' }],
    examples: [
      {
        description: 'Roll 1d20, result mod 5',
        notation: '1d20%5',
        options: { sides: 20, modifiers: { modulo: 5 } }
      },
      {
        description: 'Roll 2d6, remainder after dividing by 3',
        notation: '2d6%3',
        options: { sides: 6, quantity: 2, modifiers: { modulo: 3 } }
      }
    ]
  }
]

export const sortDocs: readonly NotationDoc[] = [
  {
    key: 'sort',
    category: 'Order',
    color: '#a3a3aa',
    colorLight: '#63636a',
    title: 'Sort',
    description:
      'Sort the dice pool in ascending or descending order. Does not affect the total — only the presentation order of dice.',
    displayBase: 'sa',
    forms: [
      { notation: 'sa', note: 'Sort ascending' },
      { notation: 'sd', note: 'Sort descending' }
    ],
    examples: [
      {
        description: 'Roll 4d6, display sorted low to high',
        notation: '4d6sa',
        options: { sides: 6, quantity: 4, modifiers: { sort: 'asc' } }
      },
      {
        description: 'Roll 4d6, display sorted high to low',
        notation: '4d6sd',
        options: { sides: 6, quantity: 4, modifiers: { sort: 'desc' } }
      }
    ]
  }
]

export const multiplyTotalDocs: readonly NotationDoc[] = [
  {
    key: '**',
    category: 'Scale',
    color: '#8bd28d',
    colorLight: '#267d30',
    title: 'Multiply Total',
    description:
      'Multiply the total where it is written, like *. Write it last to multiply the final total.',
    displayBase: '**',
    forms: [{ notation: '**n', note: 'Multiply final total by n' }],
    examples: [
      {
        description: '(roll + 3) × 2',
        notation: '2d6+3**2',
        options: { sides: 6, quantity: 2, modifiers: { plus: 3, multiplyTotal: 2 } }
      },
      {
        description: '(drop-lowest sum) × 3',
        notation: '4d6L**3',
        options: { sides: 6, quantity: 4, modifiers: { drop: { lowest: 1 }, multiplyTotal: 3 } }
      }
    ]
  }
]

/**
 * Modifier name → its doc surface(s), keyed by the schema `name` and listed in
 * MODIFIER_SCHEMAS priority order (a test holds the two in step; importing the
 * schemas here would pull them into the docs bundle). A doc group's first entry
 * is the modifier's primary surface (its category classifies the modifier).
 */
export const MODIFIER_DOCS_BY_NAME: Readonly<Record<string, readonly NotationDoc[]>> = {
  cap: capDocs,
  replace: replaceDocs,
  reroll: rerollDocs,
  explode: explodeDocs,
  compound: compoundDocs,
  penetrate: penetrateDocs,
  explodeSequence: explodeSequenceDocs,
  wildDie: wildDieDocs,
  explodeOnce: explodeOnceDocs,
  explodeLimit: explodeLimitDocs,
  unique: uniqueDocs,
  drop: dropDocs,
  keep: keepDocs,
  count: countDocs,
  subtractFailures: subtractFailuresDocs,
  deductFailures: deductFailuresDocs,
  multiply: multiplyDocs,
  plus: plusDocs,
  minus: minusDocs,
  marginBelow: marginBelowDocs,
  integerDivide: integerDivideDocs,
  modulo: moduloDocs,
  sort: sortDocs,
  multiplyTotal: multiplyTotalDocs
}

/** All modifier docs, in MODIFIER_SCHEMAS priority order. */
export const MODIFIER_NOTATION_DOCS: readonly NotationDoc[] =
  Object.values(MODIFIER_DOCS_BY_NAME).flat()
