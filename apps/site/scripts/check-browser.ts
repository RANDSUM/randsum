/**
 * Opens the built sites in a real Chromium, after `bun run build`.
 *
 * The other tests run on a simulated DOM, which neither lays out a page nor
 * loads its scripts: that is how the light/dark switch stayed dead for two weeks
 * after a Starlight upgrade. This fails on any uncaught page error, and checks the
 * controls and layout a visitor meets first, at desktop and phone width.
 *
 * Run it with `bun run check:browser`.
 */
import type { Browser, Page } from 'playwright-core'
import { launchBrowser, serve } from './browser'

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 }
] as const
type Viewport = (typeof VIEWPORTS)[number]

const failures: string[] = []
const expect = (ok: boolean, message: string): void => {
  if (!ok) failures.push(message)
}

async function open(
  browser: Browser,
  url: string,
  label: string,
  { width, height }: Viewport
): Promise<Page> {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: 'dark' })
  page.on('pageerror', error => failures.push(`${label}: page error: ${error.message}`))
  await page.goto(url, { waitUntil: 'networkidle' })
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  )
  expect(overflow <= 0, `${label}: scrolls sideways by ${overflow}px`)
  return page
}

/** The switch changes the theme, and the choice survives a reload. */
async function checkTheme(page: Page, label: string, phone: boolean): Promise<void> {
  const theme = (): Promise<string | null> => page.locator('html').getAttribute('data-theme')
  if (phone) await page.locator('.menu-button').click()
  const before = await theme()
  await page.locator('.theme-toggle:visible').click()
  const after = await theme()
  expect(before !== after, `${label}: the theme switch changed nothing (still ${after})`)
  await page.reload({ waitUntil: 'networkidle' })
  expect((await theme()) === after, `${label}: the theme choice did not survive a reload`)
}

/** Every step of a roll shows its whole label, `= total` included. */
async function checkRoll(page: Page, label: string, notation: string): Promise<void> {
  const field = page.locator('input').first()
  await field.fill(notation)
  await field.press('Enter')
  const steps = page.locator('.rsui-lanes > .rsui-step-label')
  await steps.first().waitFor({ timeout: 5000 })
  const cut = await steps.evaluateAll(all =>
    all
      .map(step => step.querySelector('.rsui-step-text') ?? step)
      .filter(text => text.clientWidth === 0 || text.scrollWidth > text.clientWidth)
      .map(text => text.textContent)
  )
  expect(cut.length === 0, `${label}: ${notation} hides step labels: ${cut.join(', ')}`)
}

const main = serve('dist')
const app = serve('dist-app')
const spec = serve('dist-notation')
const browser = await launchBrowser()

try {
  for (const viewport of VIEWPORTS) {
    const phone = viewport.name === 'phone'
    const home = await open(browser, `${main.origin}/`, `${viewport.name} /`, viewport)
    await checkTheme(home, `${viewport.name} /`, phone)
    for (const path of ['/roller/introduction/', '/games/introduction/', '/app/', '/missing/'])
      await (
        await open(browser, `${main.origin}${path}`, `${viewport.name} ${path}`, viewport)
      ).close()
    await open(browser, `${spec.origin}/`, `${viewport.name} spec`, viewport)
    const roller = await open(browser, `${app.origin}/`, `${viewport.name} app`, viewport)
    for (const notation of ['4d6R{1}L+2', '10d6L'])
      await checkRoll(roller, `${viewport.name} app`, notation)
  }
} finally {
  await browser.close()
  for (const server of [main, app, spec]) server.stop()
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`check-browser: ${failure}`)
  process.exit(1)
}
console.log('check-browser: every page opened cleanly at both widths')
