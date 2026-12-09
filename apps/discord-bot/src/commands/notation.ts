import { SlashCommandBuilder } from '../utils/builders.js'
import { buildNotationView, NOTATION_SELECT_ID } from './lib/notationView.js'
import type { Command } from '../types.js'

export const notationCommand: Command = {
  data: new SlashCommandBuilder()
    .setName('notation')
    .setDescription('RANDSUM Dice Notation Reference')
    .addBooleanOption(option =>
      option
        .setName('hidden')
        .setDescription('Make the result visible only to you')
        .setRequired(false)
    ),

  // The first page. Each category picked from the select menu inside it comes
  // back as its own POST with the chosen value, and `handleComponent` edits
  // the message in place, so there is no session to keep and an old message's
  // menu stays live.
  buildView: () => buildNotationView(),
  handleComponent: (customId, values) =>
    customId === NOTATION_SELECT_ID ? buildNotationView(values[0]) : undefined
}
