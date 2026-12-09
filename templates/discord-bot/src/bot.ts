// Your bot's commands. `/dh` comes whole from the Daggerheart spec; `/roll` is
// a hand-built command, the shape to copy for anything a game spec does not cover.
import { SlashCommandBuilder } from '@discordjs/builders'
import {
  encodeReroll,
  gameCommand,
  renderLanes,
  renderTrace,
  rollContainer
} from '@randsum/discord'
import type { Command } from '@randsum/discord'
import * as daggerheart from '@randsum/games/daggerheart'
import { roll } from '@randsum/roller'
import { notation as toNotation } from '@randsum/roller/validate'

/** The line at the bottom of every reply. */
export const FOOTER = 'Dice by RANDSUM'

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
    const result = roll(toNotation(notation))
    const rerollId = encodeReroll('roll', { notation, hidden })
    return result.rolls.map(record =>
      rollContainer({
        accent: 0x5865f2,
        headline: `${record.notation}  = ${record.total}`,
        body: renderLanes(record) ?? renderTrace(record),
        footer: FOOTER,
        rerollId
      })
    )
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
