// The product a page belongs to. Each product wears the pip die in its own
// colour and its own pattern; theme.css turns <html data-product> into that page's accent.
export type Product = 'roller' | 'games' | 'ui' | 'api' | 'app' | 'discord' | 'plugin' | 'spec'

const PREFIXES: readonly (readonly [string, Product])[] = [
  ['/roller/', 'roller'],
  ['/games/', 'games'],
  ['/ui/', 'ui'],
  ['/notation/', 'spec'],
  ['/spec', 'spec'],
  ['/api/', 'api'],
  ['/tools/discord-bot', 'discord'],
  // The plugin product is every agent surface: skills, the MCP server, the connector
  ['/tools/agents', 'plugin'],
  ['/tools/mcp', 'plugin'],
  ['/tools/claude-code-plugin', 'plugin'],
  ['/app/', 'app']
]

// In family order: what you build with first, then what you use, then the paperwork
export const PRODUCT_LABELS: Readonly<Record<Product, string>> = {
  roller: 'Roller',
  games: 'Games',
  ui: 'UI',
  api: 'API',
  app: 'App',
  discord: 'Discord bot',
  plugin: 'Plugin',
  spec: 'Spec'
}

// Each product's pattern on the die's 3x3 face, centres on a 22 pitch. The
// roller keeps the brand's R; the rest spell their initial where it reads at
// favicon size, and draw what the product does where it would not.
const [L, M, H] = [28, 50, 72] as const
type Pip = readonly [number, number]
export const PIPS: Readonly<Record<Product, readonly Pip[]>> = {
  // R
  roller: [
    [L, L],
    [M, L],
    [L, M],
    [M, M],
    [L, H],
    [H, H]
  ],
  // A gem, the d8's diamond
  games: [
    [M, L],
    [L, M],
    [H, M],
    [M, H]
  ],
  // U, the letter UI starts with: a cup that holds the roll
  ui: [
    [L, L],
    [H, L],
    [L, M],
    [H, M],
    [L, H],
    [M, H],
    [H, H]
  ],
  // A > prompt
  api: [
    [L, L],
    [M, M],
    [L, H]
  ],
  // An app icon on a home screen
  app: [
    [L, L],
    [M, L],
    [H, L],
    [L, M],
    [H, M],
    [L, H],
    [M, H],
    [H, H]
  ],
  // D
  discord: [
    [L, L],
    [M, L],
    [L, M],
    [H, M],
    [L, H],
    [M, H]
  ],
  // P: the R without its leg
  plugin: [
    [L, L],
    [M, L],
    [L, M],
    [M, M],
    [L, H]
  ],
  // Lines of text, the middle one short
  spec: [
    [L, L],
    [M, L],
    [H, L],
    [L, M],
    [L, H],
    [M, H]
  ]
}

export function productForPath(pathname: string): Product | undefined {
  return PREFIXES.find(([prefix]) => pathname.startsWith(prefix))?.[1]
}

// Where the installable Roller lives. randsum.dev/app/ is its product page.
export const APP_URL = 'https://app.randsum.dev/'

// The bot's install link, shared by every page that offers it
export const DISCORD_INSTALL_URL =
  'https://discord.com/oauth2/authorize?client_id=1290434147159904276&permissions=274877906944&scope=bot%20applications.commands'

interface ProductAction {
  readonly label: string
  readonly href: string
}

export interface ProductInfo {
  readonly id: Product
  // One line in the landing stack and the hero
  readonly tagline: string
  readonly summary: string
  readonly href: string
  readonly snippet: { readonly lang: string; readonly code: string }
  // A real screenshot for a product you look at, shown on the landing carousel in
  // place of the snippet: public/landing/<id>-dark.webp and -light.webp, same size
  readonly screenshot?: { readonly alt: string; readonly width: number; readonly height: number }
  // The hero's buttons: the first is the main one
  readonly actions: readonly [ProductAction, ...ProductAction[]]
}

// Every product, in family order: the landing page, footer and header die all follow it
export const PRODUCTS: readonly ProductInfo[] = [
  {
    id: 'roller',
    tagline: 'Write the roll, get every step back',
    summary:
      'The dice engine. Parses any notation, rolls it, and tells you what each modifier changed and why the total is what it is.',
    href: '/roller/introduction/',
    snippet: {
      lang: 'ts',
      code: "import { roll } from '@randsum/roller'\n\nconst { total, rolls } = roll('4d6L')\nrolls[0].description // ['Roll 4 6-sided dice', 'Drop lowest']"
    },
    actions: [
      { label: 'Get started', href: '/roller/getting-started/' },
      { label: 'npm', href: 'https://www.npmjs.com/package/@randsum/roller' }
    ]
  },
  {
    id: 'games',
    tagline: 'Tabletop games, ready to roll',
    summary:
      'Typed rolls for D&D 5e, Blades in the Dark, Daggerheart, Fate and more, generated from open .randsum.json specs.',
    href: '/games/introduction/',
    snippet: {
      lang: 'ts',
      code: "import { roll } from '@randsum/games/fifth'\n\nconst { result } = roll({ modifier: 5, rollingWith: 'Advantage' })"
    },
    actions: [
      { label: 'Get started', href: '/games/getting-started/' },
      { label: 'Add your own game', href: '/games/schema/contributing-a-game/' }
    ]
  },
  {
    id: 'ui',
    tagline: 'The roller as Web Components',
    summary:
      'The RANDSUM roller as one element in Max, Compact and Mini sizes, plus every part it is built from. Works in any page or framework, with React, Vue and Svelte bindings and React Native components. Import a component and your bundle gets only that component.',
    href: '/ui/introduction/',
    snippet: {
      lang: 'html',
      code: '<script type="module">\n  import \'@randsum/ui/roller\'\n</script>\n\n<randsum-roller size="mini" notation="4d6L"></randsum-roller>'
    },
    screenshot: {
      alt: 'The roller element at two sizes: Mini, one row with a dice-keys button, and Compact, with its dice keys below the field',
      width: 1000,
      height: 734
    },
    actions: [
      { label: 'Get started', href: '/ui/getting-started/' },
      { label: 'npm', href: 'https://www.npmjs.com/package/@randsum/ui' }
    ]
  },
  {
    id: 'api',
    tagline: 'Random Numbers as a service',
    summary:
      'A free, keyless REST API at api.randsum.dev: roll notation in short or long form, roll for any supported game, or draw random integers. JSON in, JSON out, from any language.',
    href: '/api/introduction/',
    snippet: {
      lang: 'bash',
      code: 'curl "https://api.randsum.dev/v1/roll?notation=4d6L"\ncurl "https://api.randsum.dev/v1/games/blades/roll?rating=3"'
    },
    actions: [
      { label: 'Get started', href: '/api/introduction/#quick-start' },
      { label: 'Endpoint reference', href: '/api/reference/' }
    ]
  },
  {
    id: 'app',
    tagline: 'A dice roller for your home screen',
    summary:
      'Any notation, every step shown, and your last rolls kept. Install it on your phone and it rolls offline, no account and no network.',
    href: '/app/',
    snippet: {
      lang: 'text',
      code: '4d6L    → 14   [6, 5, 3] dropped 1\n1d20+5  → 17\n2d8!    → 11   exploded on 8'
    },
    screenshot: {
      alt: 'The Roller app after rolling 4d6L+2 for 17: the dice 6, 4, 1 and 5, the 1 dropped, plus 2, beside the dice keys',
      width: 1000,
      height: 667
    },
    actions: [
      { label: 'Open the app', href: APP_URL },
      { label: 'Notation guide', href: '/notation/getting-started/' }
    ]
  },
  {
    id: 'discord',
    tagline: 'Roll from any Discord server',
    summary:
      'Slash commands for any notation and every supported game, with each step of the roll shown in the reply.',
    href: '/tools/discord-bot/',
    snippet: { lang: 'text', code: '/roll notation:4d6L+2\n/blades dice:3' },
    actions: [
      { label: 'Add to Discord', href: DISCORD_INSTALL_URL },
      { label: 'All commands', href: '/tools/discord-bot/#commands' }
    ]
  },
  {
    id: 'plugin',
    tagline: 'Real dice for Claude and other agents',
    summary:
      'Everything an AI agent needs to roll for real: skills for notation, odds and game specs, and the RANDSUM MCP server, as a Claude Code plugin or a Claude connector.',
    href: '/tools/claude-code-plugin/',
    snippet: {
      lang: 'bash',
      code: '/plugin marketplace add RANDSUM/randsum\n/plugin install randsum@randsum'
    },
    screenshot: {
      alt: 'The roll card RANDSUM shows in Claude for 4d6L+2: the total, each die, the dropped one, and Roll again',
      width: 1000,
      height: 666
    },
    actions: [
      { label: 'Set it up', href: '/tools/claude-code-plugin/#setup' },
      { label: 'Every agent option', href: '/tools/agents/' }
    ]
  },
  {
    id: 'spec',
    tagline: 'An open standard for dice notation',
    summary:
      'RANDSUM Dice Notation: one grammar, modifiers that run in the order written, and conformance levels any roller can implement.',
    href: 'https://notation.randsum.dev/',
    snippet: {
      lang: 'text',
      code: '4d6R{1}L+2\n\nroll 4d6 → reroll 1s → drop lowest → add 2'
    },
    actions: [
      { label: 'Read the spec', href: 'https://notation.randsum.dev/' },
      { label: 'Getting started', href: '/notation/getting-started/' }
    ]
  }
]

export function productInfo(id: Product): ProductInfo {
  const info = PRODUCTS.find(product => product.id === id)
  if (info === undefined) throw new Error(`Unknown product: ${id}`)
  return info
}

// Each product's front page, which opens with its ProductHero instead of a plain title
const HERO_PAGES: Readonly<Record<string, Product>> = {
  '/roller/introduction/': 'roller',
  '/games/introduction/': 'games',
  '/ui/introduction/': 'ui',
  '/notation/introduction/': 'spec',
  '/api/introduction/': 'api',
  '/tools/discord-bot/': 'discord',
  '/tools/claude-code-plugin/': 'plugin',
  '/app/': 'app'
}

export function heroProductForPath(pathname: string): Product | undefined {
  return HERO_PAGES[pathname.endsWith('/') ? pathname : `${pathname}/`]
}
