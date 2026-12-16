// Tools other people build on RANDSUM: partners, not products. They keep their
// own names and looks, wear their game's colour (`--game-<id>`) and never a
// product pip, which stays first-party. Rendered by BuiltWith.astro (the
// showcase) and PlayItWith.astro (each game page's "Play it with" links).
/** A game with a `--game-<id>` colour and a page at /games/<id>/. */
export type GameId =
  | 'blades'
  | 'daggerheart'
  | 'fate'
  | 'fifth'
  | 'pbta'
  | 'root-rpg'
  | 'salvageunion'

export interface BuiltWithTool {
  readonly id: string
  readonly name: string
  readonly url: string
  readonly game: GameId
  readonly description: string
  /** The RANDSUM packages it rolls with, as it imports them. */
  readonly uses: readonly string[]
  /** Left off the site for now; drop the flag to show it again. */
  readonly hidden?: true
}

const TOOLS: readonly BuiltWithTool[] = [
  {
    id: 'duality-town',
    name: 'Duality.town',
    url: 'https://duality.town/',
    game: 'daggerheart',
    description:
      'A searchable, linkable Daggerheart SRD with a character builder, campaigns and a Discord bot.',
    uses: ['@randsum/games/daggerheart', '@randsum/roller']
  },
  {
    id: 'vellum',
    name: 'Vellum',
    url: 'https://vellumhud.com/',
    game: 'daggerheart',
    description:
      'Your Daggerheart character sheet as a camera overlay: Hope, HP, Stress and Armor on your video tile.',
    uses: ['@randsum/games/daggerheart'],
    // Links to Vellum are hidden for now (Jrvs, 16 Dec 2026).
    hidden: true
  },
  {
    id: 'salvageunion-io',
    name: 'SalvageUnion.io',
    url: 'https://salvageunion.io/',
    game: 'salvageunion',
    description:
      'The Salvage Union rules reference and character manager, with a JSON API and a Discord bot.',
    uses: ['@randsum/games/salvageunion', '@randsum/roller']
  }
]

/** The tools the site shows: all but the hidden ones. */
export const BUILT_WITH: readonly BuiltWithTool[] = TOOLS.filter(tool => !tool.hidden)

export function toolsFor(game: GameId): readonly BuiltWithTool[] {
  return BUILT_WITH.filter(tool => tool.game === game)
}
