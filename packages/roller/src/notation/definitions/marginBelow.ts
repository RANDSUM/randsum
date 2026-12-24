import { type NotationSchema, defineNotationSchema } from '../schema'

const marginBelowPattern = /[Mm][Ss]\{<=?(\d+)\}/

export const marginBelowSchema: NotationSchema<number> = defineNotationSchema<number>({
  name: 'marginBelow',
  priority: 92,
  lexemeKey: 'ms{<..}',
  category: 'Scale',

  pattern: marginBelowPattern,

  parse: notation => {
    const match = marginBelowPattern.exec(notation)
    if (!match) return {}
    return { marginBelow: Number(match[1]) }
  },

  toNotation: options => `ms{<${options}}`,

  toDescription: options => [`Margin below ${options}: ${options} minus the total`]
})
