// Your bot's commands. `/dh` comes whole from the Daggerheart spec; `/roll` is
// a hand-built command, the shape to copy for anything a game spec does not cover.
import { SlashCommandBuilder } from '@discordjs/builders'
import {
  encodeReroll,
  gameCommand,
  measureContainer,
  renderLanes,
  renderTrace,
  renderWorkings,
  rollContainer
} from '@randsum/discord'
import type { Command } from '@randsum/discord'
import * as daggerheart from '@randsum/games/daggerheart'
import { roll } from '@randsum/roller'
import { RollError } from '@randsum/roller/errors'
import { cappedRandom, exceedsLimits } from '@randsum/roller/results'
import { notation as toNotation } from '@randsum/roller/validate'

/** The line at the bottom of every reply. */
export const FOOTER = 'Dice by RANDSUM'

// What fits in one Discord message: seven containers come to 37 of its 40
// components. The draw cap stops exploding and rerolled dice from running away.
const LIMITS = { maxTotalDice: 100, maxPools: 7, maxSides: 10_000 } as const
const MAX_DRAWS = 1000
const MESSAGE_TEXT_LIMIT = 4000

const rollCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('roll')
    .setDescription('Roll dice, such as 4d6L or 2d20H+5')
    .addStringOption(option =>
      option.setName('notation').setDescription('Dice notation').setRequired(true)
    )
    .addBooleanOption(option =>
      option.setName('hidden').setDescription('Show the roll only to you')
    ),
  buildView: ({ options }) => {
    const notation = options.getString('notation', true)
    const hidden = options.getBoolean('hidden') ?? false
    // Throws on bad notation; the kit turns that into an error only the user sees.
    const valid = toNotation(notation)
    const problem = exceedsLimits(valid, LIMITS)
    if (problem !== undefined) throw new RollError(problem)
    const result = roll(valid, { randomFn: cappedRandom(MAX_DRAWS) })
    const rerollId = encodeReroll('roll', { notation, hidden })
    // How the pools reach the total, where they cannot show it themselves.
    // They get a container of their own, so a long pool's body is never cut
    // off with them, unless the message has no room for one more: then they go
    // under the last pool, whose dice are few (at most 100 in all)
    const build = (workings: readonly string[]) => {
      const own = workings.length > 0 && result.rolls.length < LIMITS.maxPools
      const last = result.rolls.length - 1
      const pools = result.rolls.map((record, index) =>
        rollContainer({
          accent: 0x5865f2,
          headline: `${record.notation}  = ${record.total}`,
          body: [
            ...(renderLanes(record) ?? renderTrace(record)),
            ...(!own && index === last ? workings : [])
          ],
          footer: FOOTER,
          // One button rerolls the whole roll, and Discord refuses two with one id
          rerollId: index === 0 ? rerollId : undefined
        })
      )
      return own
        ? [
            ...pools,
            rollContainer({
              accent: 0x5865f2,
              headline: `= ${result.total}`,
              body: workings,
              footer: FOOTER
            })
          ]
        : pools
    }
    // A message holds about 4000 characters of text: past that, leave the workings out
    const view = build(renderWorkings(result))
    const length = view.reduce((sum, container) => sum + measureContainer(container), 0)
    return length <= MESSAGE_TEXT_LIMIT ? view : build([])
  }
}

export const commands: readonly Command[] = [
  rollCommand,
  gameCommand({
    name: 'dh',
    game: 'daggerheart',
    inputs: daggerheart.inputs,
    roll: input => daggerheart.roll(input),
    footer: FOOTER
  })
]
