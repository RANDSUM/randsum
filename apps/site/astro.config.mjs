// @ts-check
import { defineConfig, fontProviders } from 'astro/config'

import fs from 'node:fs'
import starlight from '@astrojs/starlight'
import starlightPageActions from 'starlight-page-actions'
import starlightSidebarTopics from 'starlight-sidebar-topics'
import react from '@astrojs/react'
import kithtown from 'kithtown/astro'

// https://astro.build/config
export default defineConfig({
  base: '/',
  // Redirects live in `public/_redirects`, which Workers Static Assets serves
  // as real 301s. Astro's own `redirects` option
  // would only emit meta-refresh pages without an adapter.
  fonts: [
    {
      name: 'Gabarito',
      cssVariable: '--font-gabarito',
      provider: fontProviders.google(),
      weights: [400, 500, 600, 700, 800],
      styles: ['normal']
    },
    {
      name: 'JetBrains Mono',
      cssVariable: '--font-jetbrains-mono',
      provider: fontProviders.google(),
      weights: [400, 500, 600, 700],
      styles: ['normal']
    },
    // The notation spec's body face, and only the spec's: a formal document
    // reads apart from the product pages (src/spec/SpecLayout.astro)
    {
      name: 'Source Serif 4',
      cssVariable: '--font-source-serif',
      provider: fontProviders.google(),
      weights: [400, 600],
      styles: ['normal', 'italic']
    }
  ],
  site: 'https://randsum.dev',
  vite: {
    // satteri (Starlight's Markdown renderer) loads a native binding relative to
    // its own files, which breaks once Vite bundles it into the prerender chunks.
    ssr: { external: ['satteri'] },
    environments: { prerender: { resolve: { external: ['satteri'] } } }
  },
  integrations: [
    // The Kith.town kit's build tooling: the sitemap, llms.txt and the build
    // refusals (dead links, page titles). Only this private site uses
    // kithtown; no published RANDSUM package depends on it. Listed before starlight(), which
    // otherwise adds a sitemap of its own; its files still go in after every
    // other integration's, so its llms.txt replaces the page list
    // starlight-page-actions writes.
    kithtown({
      // Not a game's site: only its name and address.
      game: { name: 'RANDSUM', site: 'https://randsum.dev' },
      info: false,
      llms: {
        // The one hand-edited source, the repo root.
        text: fs.readFileSync(new URL('../../llms.txt', import.meta.url), 'utf-8'),
        pages: 'Documentation Pages',
        // RANDSUM invites agents in (its API and MCP server are for them), so
        // the kit's game-site rule, read but never operate, is left out.
        agentUse: false
      },
      replaces: ['/llms.txt'],
      // /app-shell/ is the Roller's shell, moved to app.randsum.dev by
      // scripts/build-app.ts, and /spec/ moves to notation.randsum.dev
      // (scripts/build-notation.ts): randsum.dev serves neither.
      sitemap: { exclude: ['/app-shell/*', '/spec/*'] },
      // Those two hosts' pages link files that live on their own hosts.
      refuse: { ignore: ['/app-shell', '/spec'] }
    }),
    starlight({
      title: 'RANDSUM',
      favicon: '/favicon.svg',
      routeMiddleware: './src/routeData.ts',
      head: [
        {
          tag: 'meta',
          attrs: { property: 'og:image', content: 'https://randsum.dev/og-image.png' }
        },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
        {
          tag: 'meta',
          attrs: { property: 'og:image:alt', content: 'RANDSUM: Throw Dice, Not Exceptions.' }
        },
        {
          tag: 'meta',
          attrs: { name: 'twitter:image', content: 'https://randsum.dev/og-image.png' }
        },
        {
          tag: 'meta',
          attrs: { name: 'twitter:card', content: 'summary_large_image' }
        }
      ],
      social: [
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/RANDSUM/randsum'
        },
        {
          icon: 'discord',
          label: 'Discord Bot',
          href: '/tools/discord-bot/'
        }
      ],
      editLink: {
        baseUrl: 'https://github.com/RANDSUM/randsum/edit/main/apps/site/'
      },
      lastUpdated: true,
      // Code wears the site's own panel, with no editor or terminal window drawn round it.
      expressiveCode: {
        defaultProps: { frame: 'none' },
        styleOverrides: {
          borderRadius: 'var(--rs-radius-md)',
          borderColor: 'var(--rs-gray-5)'
        }
      },
      components: {
        Head: './src/components/Head.astro',
        Header: './src/components/Header.astro',
        PageTitle: './src/components/PageTitle.astro',
        SiteTitle: './src/components/SiteTitle.astro',
        ThemeSelect: './src/components/ThemeSelect.astro',
        Footer: './src/components/Footer.astro',
        SocialIcons: './src/components/SocialIcons.astro'
      },
      plugins: [
        starlightPageActions({
          baseUrl: 'https://randsum.dev',
          actions: {
            chatgpt: true,
            claude: true,
            t3chat: true,
            v0: true,
            markdown: true
          }
        }),
        starlightSidebarTopics([
          {
            label: 'Start',
            link: '/welcome/introduction/',
            icon: 'open-book',
            items: [
              { label: 'Introduction', slug: 'welcome/introduction' },
              { label: 'Ecosystem overview', slug: 'welcome/ecosystem-overview' },
              { label: 'Attribution', slug: 'welcome/attribution' },
              { label: 'About the dev', slug: 'welcome/about' },
              { label: 'Privacy policy', slug: 'privacy' }
            ]
          },
          {
            label: 'Roller',
            link: '/roller/introduction/',
            icon: 'random',
            items: [
              { label: 'Introduction', slug: 'roller/introduction' },
              { label: 'Getting started', slug: 'roller/getting-started' },
              { label: 'Roll options', slug: 'roller/roll-options' },
              { label: 'Modifiers', slug: 'roller/modifiers' },
              { label: 'Error handling', slug: 'roller/error-handling' },
              { label: 'API reference', slug: 'roller/api-reference' }
            ]
          },
          {
            label: 'Games',
            link: '/games/introduction/',
            icon: 'puzzle',
            items: [
              { label: 'Introduction', slug: 'games/introduction' },
              { label: 'Getting started', slug: 'games/getting-started' },
              { label: 'Built with RANDSUM', slug: 'games/built-with' },
              { label: 'Roll on your own tables', slug: 'games/tables' },
              {
                label: 'Schema',
                items: [
                  { label: 'Overview', slug: 'games/schema/overview' },
                  { label: 'Schema reference', slug: 'games/schema/reference' },
                  { label: 'The schema API', slug: 'games/schema/schema-api' },
                  {
                    label: 'Contributing a game',
                    slug: 'games/schema/contributing-a-game'
                  }
                ]
              },
              {
                label: 'Game systems',
                items: [
                  { label: 'Blades in the Dark', slug: 'games/blades' },
                  { label: 'D&D 5e', slug: 'games/fifth' },
                  { label: 'Daggerheart', slug: 'games/daggerheart' },
                  { label: 'Fate Core', slug: 'games/fate' },
                  { label: 'Powered by the Apocalypse', slug: 'games/pbta' },
                  { label: 'Root RPG', slug: 'games/root-rpg' },
                  { label: 'Salvage Union', slug: 'games/salvageunion' }
                ]
              }
            ]
          },
          {
            label: 'UI',
            link: '/ui/introduction/',
            icon: 'seti:html',
            items: [
              { label: 'Introduction', slug: 'ui/introduction' },
              { label: 'Getting started', slug: 'ui/getting-started' },
              { label: 'Components', slug: 'ui/components' },
              { label: 'Gallery', slug: 'ui/gallery' }
            ]
          },
          {
            label: 'API',
            link: '/api/introduction/',
            icon: 'rocket',
            items: [
              { label: 'Introduction', slug: 'api/introduction' },
              { label: 'Rolling dice', slug: 'api/rolling' },
              { label: 'Game systems', slug: 'api/games' },
              { label: 'Random numbers', slug: 'api/random' },
              { label: 'Endpoint reference', slug: 'api/reference' }
            ]
          },
          {
            label: 'Tools',
            link: '/tools/discord-bot/',
            icon: 'setting',
            items: [
              {
                label: 'AI Agents',
                items: [
                  { label: 'Overview', slug: 'tools/agents' },
                  { label: 'Claude Code plugin', slug: 'tools/claude-code-plugin' },
                  { label: 'Claude connector and MCP', slug: 'tools/mcp' }
                ]
              },
              { label: 'Discord bot', slug: 'tools/discord-bot' },
              { label: 'Discord bot kit', slug: 'tools/discord-kit' },
              { label: 'Hosted schema', slug: 'tools/http-api' }
            ]
          },
          {
            label: 'Notation',
            link: '/notation/introduction/',
            icon: 'document',
            items: [
              { label: 'Introduction', slug: 'notation/introduction' },
              { label: 'Getting started', slug: 'notation/getting-started' },
              {
                label: 'RDN syntax guide',
                slug: 'notation/randsum-dice-notation'
              },
              { label: 'Validation and parsing', slug: 'notation/validation-and-parsing' },
              { label: 'API reference', slug: 'notation/api-reference' },
              { label: 'Formal specification', link: 'https://notation.randsum.dev/' }
            ]
          }
        ])
      ],
      customCss: ['./src/styles/theme.css', './src/styles/custom.css']
    }),
    react()
  ],
  prefetch: false,
  output: 'static'
})
