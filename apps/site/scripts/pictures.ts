/**
 * Draws the pictures the site ships, from the products as they are now:
 *
 * - `public/og-image.png` and `public/og/<product>.png`, the cards shown when a
 *   link is shared, from `PRODUCTS` and the theme's tokens
 * - `public/app/roller-phone-<theme>.png`, the built app at phone size
 * - `public/discord-roll-<n>.png`, the Discord bot kit's own reply to a roll, drawn
 *   the way Discord shows it (a rendering, since a screenshot needs an account)
 *
 * Run `bun run build`, then `bun run pictures`, after a product changes its look,
 * name or tagline, and commit what changed.
 */
import { join } from 'node:path'
import { renderLanes, rollContainer } from '@randsum/discord'
import { roll } from '@randsum/roller/roll'
import { createSeededRandom } from '@randsum/roller/random'
import type { Browser, Page } from 'playwright-core'
import { PIPS, PRODUCT_LABELS, type Product, PRODUCTS } from '../src/utils/product'
import { launchBrowser, serve } from './browser'

const PUBLIC = join(import.meta.dir, '..', 'public')
const ADDRESSES: Partial<Record<Product, string>> = {
  api: 'api.randsum.dev',
  app: 'app.randsum.dev',
  spec: 'notation.randsum.dev',
  ui: 'randsum.dev/ui'
}
/** What each card adds under the product's tagline: one line, no counts. */
const DETAILS: Readonly<Record<Product, string>> = {
  roller: 'The zero-dependency TypeScript dice engine',
  games: 'Game-aware rolls for the tabletop systems you play',
  ui: 'Every size and every part, each imported on its own',
  api: 'A free, keyless REST API for dice, game rolls and random integers',
  app: 'Any notation, every step shown, and it rolls offline',
  discord: 'Slash commands for any roll and the games you play',
  plugin: 'A Claude Code plugin and a Claude connector, with the RANDSUM MCP server',
  spec: 'RANDSUM Dice Notation: one grammar for every dice roller'
}

/** A card's headline where it is not the product's tagline. */
const HEADLINES: Partial<Record<Product, string>> = { games: 'Your Games, Ready to Roll' }

function die(product: Product, size: number, colour = `var(--product-${product}-fill)`): string {
  const pips = PIPS[product].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="8" />`).join('')
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100">
    <rect width="100" height="100" rx="26" fill="${colour}" /><g fill="var(--rs-bg)">${pips}</g></svg>`
}

const CARD_CSS = `
  body { margin: 0; background: var(--rs-bg); color: var(--rs-fg); font-family: var(--rs-font-sans); }
  .card { box-sizing: border-box; position: relative; width: 1200px; height: 630px; padding: 96px; }
  .corner { position: absolute; inset: 0; opacity: 0.22;
    background: radial-gradient(circle at 100% 0, var(--p), transparent 55%); }
  .card > * { position: relative; } .card > .corner { position: absolute; }
  .lockup { display: flex; align-items: center; gap: 28px; font-weight: 800; }
  .brand { font-size: 34px; line-height: 1.1; }
  .name { font-size: 80px; line-height: 1; letter-spacing: -0.02em; color: var(--p-text); }
  .family-name { font-size: 100px; line-height: 1; letter-spacing: -0.01em; }
  h1 { margin: 68px 0 0; padding: 0; font-size: 60px; line-height: 1.15; letter-spacing: -0.02em; font-weight: 800; }
  p { margin: 20px 0 0; font-size: 28px; line-height: 1.4; color: var(--rs-gray-2); }
  .address { position: absolute; left: 96px; bottom: 72px; margin: 0; font-size: 24px; font-weight: 600; color: var(--rs-fg); }
  .family { position: absolute; left: 96px; right: 96px; bottom: 84px; display: flex;
    justify-content: space-between; font-size: 23px; font-weight: 700; }
  .family span { display: flex; align-items: center; gap: 10px; white-space: nowrap; }`

const familyCard = `<div class="card">
  <div class="lockup">${die('roller', 120, 'var(--rs-fg)')}<div class="family-name">RANDSUM</div></div>
  <h1>Throw Dice, Not Exceptions.</h1>
  <p>The TypeScript dice engine, its games, spec, API and tools · randsum.dev</p>
  <div class="family">${PRODUCTS.map(
    ({ id }) => `<span>${die(id, 36)}${PRODUCT_LABELS[id]}</span>`
  ).join('')}</div></div>`

const productCard = ({ id, tagline }: (typeof PRODUCTS)[number]): string => `
  <div class="card" style="--p: var(--product-${id}-fill); --p-text: var(--product-${id})">
  <div class="corner"></div>
  <div class="lockup">${die(id, 128)}<div><div class="brand">RANDSUM</div>
    <div class="name">${PRODUCT_LABELS[id]}</div></div></div>
  <h1>${HEADLINES[id] ?? tagline}</h1><p>${DETAILS[id]}</p>
  <div class="address">${ADDRESSES[id] ?? 'randsum.dev'}</div></div>`

/** Replaces a built page's content, keeping its fonts and theme tokens. */
async function draw(page: Page, css: string, html: string): Promise<void> {
  await page.evaluate(
    ([style, body]) => {
      document.documentElement.dataset['theme'] = 'dark'
      document.body.innerHTML = `<style>${style}</style>${body}`
    },
    [css, html] as const
  )
  await page.evaluate(() => document.fonts.ready)
}

async function cards(browser: Browser, origin: string): Promise<void> {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.goto(`${origin}/404.html`, { waitUntil: 'networkidle' })
  await draw(page, CARD_CSS, familyCard)
  await page.screenshot({ path: join(PUBLIC, 'og-image.png') })
  for (const product of PRODUCTS) {
    await draw(page, CARD_CSS, productCard(product))
    await page.screenshot({ path: join(PUBLIC, 'og', `${product.id}.png`) })
  }
  await page.close()
}

async function phones(browser: Browser, origin: string): Promise<void> {
  for (const colorScheme of ['dark', 'light'] as const) {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      colorScheme
    })
    // The same dice every run, so the pictures change only when the app does
    await page.addInitScript(() => {
      const state = { value: 7 }
      Math.random = () => {
        state.value = (state.value * 16807) % 2147483647
        return state.value / 2147483647
      }
    })
    await page.goto(`${origin}/`, { waitUntil: 'networkidle' })
    const field = page.locator('input').first()
    for (const notation of ['1d20+5', '2d8!', '4d6L+2']) {
      await field.fill(notation)
      await field.press('Enter')
    }
    await field.blur()
    await page.screenshot({ path: join(PUBLIC, 'app', `roller-phone-${colorScheme}.png`) })
    await page.close()
  }
}

// Discord's own dark theme: the surface a reply sits on, not RANDSUM's
const DISCORD_CSS = `
  body { margin: 0; background: #313338; color: #dbdee1; font: 16px/1.375 var(--rs-font-sans); }
  .message { box-sizing: border-box; display: flex; gap: 16px; width: 480px; padding: 16px; }
  .avatar { flex: none; width: 40px; height: 40px; border-radius: 50%; }
  .author { display: flex; align-items: center; gap: 6px; font-weight: 600; color: #f2f3f5; }
  .app { padding: 0 5px; border-radius: 4px; background: #5865f2; color: #fff; font-size: 12px; line-height: 1.4; }
  .container { margin-top: 6px; padding: 14px 16px; border: 1px solid #3f4147; border-left: 4px solid #5865f2;
    border-radius: 8px; background: #2b2d31; }
  .head { display: flex; justify-content: space-between; align-items: center; }
  .head b { font-size: 24px; color: #f2f3f5; }
  .button { padding: 6px 14px; border-radius: 6px; background: #4e5058; color: #fff; font-size: 14px; font-weight: 600; }
  hr { margin: 10px 0; border: 0; border-top: 1px solid #3f4147; }
  pre { margin: 0 0 6px; padding: 8px; border: 1px solid #1e1f22; border-radius: 4px; background: #1e1f22;
    color: #dbdee1; font: 14px/1.3 var(--rs-font-mono); }
  small { display: block; font-size: 12px; color: #949ba4; }
  code { padding: 1px 3px; border-radius: 3px; background: #1e1f22; font: 11px var(--rs-font-mono); }`

const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

/** The parts of Discord's Markdown a reply uses: headings, code, small print and bold. */
function markdown(content: string): string {
  return escapeHtml(content)
    .split(/```\n?/)
    .map((part, index) =>
      index % 2 === 1
        ? `<pre>${part.trimEnd()}</pre>`
        : part
            .split('\n')
            .filter(line => line.length > 0)
            .map(line => line.replace(/`([^`]+)`/g, '<code>$1</code>'))
            .map(line => line.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'))
            .map(line =>
              line.startsWith('## ')
                ? `<b>${line.slice(3)}</b>`
                : line.startsWith('-# ')
                  ? `<small>${line.slice(3)}</small>`
                  : `<div>${line}</div>`
            )
            .join('')
    )
    .join('')
}

/** One component of the reply as HTML, from the JSON the bot would send to Discord. */
function component(node: unknown): string {
  if (typeof node !== 'object' || node === null) return ''
  if ('content' in node) return markdown(String(node.content))
  const children =
    'components' in node && Array.isArray(node.components)
      ? node.components.map(component).join('')
      : ''
  if ('accessory' in node) {
    return `<div class="head">${children}<span class="button">Reroll</span></div>`
  }
  return children.length > 0 ? children : '<hr>'
}

async function discord(browser: Browser, origin: string): Promise<void> {
  const page = await browser.newPage({
    viewport: { width: 480, height: 600 },
    deviceScaleFactor: 2
  })
  await page.goto(`${origin}/404.html`, { waitUntil: 'networkidle' })
  const examples = [
    { file: 'discord-roll-drop.png', notation: '4d6R{1}L+2', seed: 38 },
    { file: 'discord-roll-explode.png', notation: '3d8!+5', seed: 22 }
  ] as const
  for (const { file, notation, seed } of examples) {
    const [record] = roll(notation, { randomFn: createSeededRandom(seed) }).rolls
    if (record === undefined) throw new Error(`${notation} rolled nothing`)
    // The same options /roll passes in apps/discord-bot
    const reply = rollContainer({
      accent: 0x5865f2,
      headline: String(record.total),
      consequence: record.description.join(' · '),
      body: renderLanes(record) ?? [],
      derivation: notation,
      rerollId: 'reroll'
    })
    await draw(
      page,
      DISCORD_CSS,
      `<div class="message"><img class="avatar" src="/brand/discord-bot-avatar.png" alt="">
      <div style="flex:1"><div class="author">RANDSUM <span class="app">APP</span></div>
      <div class="container">${component(reply.toJSON())}</div></div></div>`
    )
    await page.waitForFunction(() => [...document.images].every(image => image.complete))
    await page.locator('.message').screenshot({ path: join(PUBLIC, file) })
  }
  await page.close()
}

const main = serve('dist')
const app = serve('dist-app')
const browser = await launchBrowser()
try {
  await Promise.all([
    cards(browser, main.origin),
    phones(browser, app.origin),
    discord(browser, main.origin)
  ])
} finally {
  await browser.close()
  main.stop()
  app.stop()
}
console.log('pictures: wrote the social cards, the phone pictures and the Discord replies')
