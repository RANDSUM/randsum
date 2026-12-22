// What the scripts that open the built sites share: a server for each built
// directory, and a real Chromium.
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { type Browser, chromium } from 'playwright-core'

const site = join(import.meta.dir, '..')

/** Serves one built directory as Workers static assets would: folders by their index.html. */
export function serve(dir: string): { readonly origin: string; stop(): void } {
  const root = join(site, dir)
  if (!existsSync(join(root, 'index.html'))) {
    console.error(`${dir}/ is missing; run \`bun run build\` first`)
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

/**
 * The machine's Chrome (preinstalled on GitHub's Ubuntu runners), or the build
 * CHROMIUM_PATH names.
 */
export function launchBrowser(): Promise<Browser> {
  const executablePath = process.env['CHROMIUM_PATH']
  return chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' })
}
