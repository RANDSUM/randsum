/**
 * Assembles dist-app/, the static assets for app.randsum.dev (`--mode app` in cloudflare/cloudflare.config.ts).
 *
 * Astro builds the Roller's shell with the rest of the site, at /app-shell/.
 * This lifts it to dist-app/index.html beside the app's own files from
 * app-public/ (manifest, service worker, icons, _headers) and the fingerprinted
 * /_astro/ assets it loads, then deletes /app-shell/ from dist/ so randsum.dev
 * never serves a second copy, and names the service worker's cache after the
 * build. Runs as the second half of `bun run build`.
 */
import { createHash } from 'node:crypto'
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dir, '..')
const dist = join(root, 'dist')
const out = join(root, 'dist-app')
const shell = join(dist, 'app-shell', 'index.html')

if (!existsSync(shell)) {
  console.error(`build-app: ${shell} is missing; run astro build first`)
  process.exit(1)
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
cpSync(join(root, 'app-public'), out, { recursive: true })
cpSync(shell, join(out, 'index.html'))
cpSync(join(dist, '_astro'), join(out, '_astro'), { recursive: true })
cpSync(join(dist, 'favicon.ico'), join(out, 'favicon.ico'))
rmSync(join(dist, 'app-shell'), { recursive: true, force: true })

// The service worker's cache is named after this build: every file in
// dist-app/, by path and content, so a deploy that changes any of them (the
// page, a fingerprinted file, the manifest, an icon, the worker) ships a new
// sw.js, whose activation deletes the builds before the previous one
// (app-public/sw.js).
const DEV_CACHE = "const CACHE = 'randsum-app-dev'"
const files = readdirSync(out, { recursive: true })
  .map(String)
  .filter(file => statSync(join(out, file)).isFile())
  .sort()
const build = files
  .reduce(
    (hash, file) => hash.update(file).update(readFileSync(join(out, file))),
    createHash('sha256')
  )
  .digest('hex')
  .slice(0, 12)
const worker = join(out, 'sw.js')
const source = readFileSync(worker, 'utf8')
if (!source.includes(DEV_CACHE)) {
  console.error(`build-app: ${worker} no longer has ${DEV_CACHE}; update build-app.ts`)
  process.exit(1)
}
writeFileSync(worker, source.replace(DEV_CACHE, `const CACHE = 'randsum-app-${build}'`))

console.log('build-app: wrote dist-app/ for app.randsum.dev')
