/**
 * Opens the built sites in a real Chromium, after `bun run build`.
 *
 * The other tests run on a simulated DOM, which neither lays out a page nor
 * loads its scripts: that is how the light/dark switch stayed dead for two weeks
 * after a Starlight upgrade. This fails on any uncaught page error, and checks the
 * controls and layout a visitor meets first, at desktop and phone width.
 *
 * Uses the machine's Chrome (preinstalled on GitHub's Ubuntu runners). Set
 * CHROMIUM_PATH to use another build. Run it with `bun run check:browser`.
 */
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { type Browser, chromium, type Page } from 'playwright-core'

const site = join(import.meta.dir, '..')

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 }
] as const
type Viewport = (typeof VIEWPORTS)[number]

/** Serves one built directory as Workers static assets would: folders by their index.html. */
function serve(dir: string): { readonly origin: string; stop(): void } {
  const root = join(site, dir)
  if (!existsSync(join(root, 'index.html'))) {
    console.error(`check-browser: ${dir}/ is missing; run \`bun run build\` first`)
    process.exit(1)
  }
  const server = Bun.serve({
    port: 0,
    fetch(request): Response {
      const path = join(root, decodeURIComponent(new URL(request.url).pathname))
      const file =
        existsSync(path) && statSync(path).isDirectory() ? join(path, 'index.html') : path
      if (path.startsWith(root) && existsSync(file)) return new Response(Bun.file(file))
      const missing = join(root, '404.html')
      return new Response(existsSync(missing) ? Bun.file(missing) : 'Not found', { status: 404 })
    }
  })
  return { origin: `http://localhost:${server.port}`, stop: () => server.stop(true) }
}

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
const executablePath = process.env['CHROMIUM_PATH']
const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })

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
