/**
 * Assembles dist-notation/, the static assets for notation.randsum.dev
 * (`--mode notation` in cloudflare/cloudflare.config.ts), the spec's own host.
 *
 * Astro builds the spec pages with the rest of the site, under /spec/
 * (src/pages/spec/). This lifts them to the root of dist-notation/ beside the
 * fingerprinted /_astro/ assets and favicons they load, writes the host's
 * robots.txt, sitemap.xml and _headers, then deletes /spec/ from dist/ so randsum.dev
 * never serves a second copy: its _redirects send /spec/* there instead. The
 * pages already link by their paths on this host (src/spec/urls.ts). Runs as
 * the last step of `bun run build`.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { NOTATION_ORIGIN } from '../src/spec/urls'

const root = join(import.meta.dir, '..')
const dist = join(root, 'dist')
const spec = join(dist, 'spec')
const out = join(root, 'dist-notation')

if (!existsSync(join(spec, 'index.html'))) {
  console.error(`build-notation: ${spec}/index.html is missing; run astro build first`)
  process.exit(1)
}

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
cpSync(spec, out, { recursive: true })
cpSync(join(dist, '_astro'), join(out, '_astro'), { recursive: true })
for (const file of ['favicon.ico', 'favicon.svg']) cpSync(join(dist, file), join(out, file))

// Astro writes a nested 404 page as a directory; the Worker's not-found
// handling wants /404.html at the root.
if (existsSync(join(out, '404', 'index.html'))) {
  renameSync(join(out, '404', 'index.html'), join(out, '404.html'))
  rmSync(join(out, '404'), { recursive: true, force: true })
}

// Revision permalinks. A document that names its revision's URL in its Status
// section ("This revision: /v/1.0.0/rev-1/") gets that path, a copy of its
// version page while that is its current revision. Earlier revisions of it
// redirect to their text at the release tag, v<version>-rev.<n>, which the
// notation-spec release workflow pushes for every revision.
const specSource = join(root, 'node_modules', '@randsum', 'notation-spec', 'spec')
const GITHUB_BLOB = 'https://github.com/RANDSUM/notation-spec/blob'
const redirects: string[] = []
function markdownFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return markdownFiles(path)
    return /^v\d+\.\d+\.\d+\.md$/.test(name) ? [path] : []
  })
}
for (const file of markdownFiles(specSource)) {
  const text = readFileSync(file, 'utf-8')
  const version = /^version: (\S+)$/m.exec(text)?.[1]
  const thisVersion = /\*\*This version:\*\* https:\/\/notation\.randsum\.dev(\/\S*)/.exec(
    text
  )?.[1]
  const thisRevision = /\*\*This revision:\*\* https:\/\/notation\.randsum\.dev(\/\S*)/.exec(
    text
  )?.[1]
  const revision = /\/rev-(\d+)\//.exec(thisRevision ?? '')?.[1]
  if (
    version === undefined ||
    thisVersion === undefined ||
    thisRevision === undefined ||
    revision === undefined
  )
    continue
  const page = join(out, thisVersion, 'index.html')
  if (!existsSync(page)) {
    console.error(
      `build-notation: ${relative(specSource, file)} names ${thisVersion}, which was not built`
    )
    process.exit(1)
  }
  mkdirSync(join(out, thisRevision), { recursive: true })
  cpSync(page, join(out, thisRevision, 'index.html'))
  const source = relative(dirname(specSource), file)
  for (const earlier of Array.from({ length: Number(revision) - 1 }, (_, i) => i + 1)) {
    const path = thisRevision.replace(/\/rev-\d+\//, `/rev-${earlier}/`)
    redirects.push(`${path} ${GITHUB_BLOB}/v${version}-rev.${earlier}/${source} 302`)
  }
}
if (redirects.length > 0) writeFileSync(join(out, '_redirects'), `${redirects.join('\n')}\n`)

/** Every page's path on the host: a directory with an index.html. */
function pages(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    if (name === '_astro' || !statSync(path).isDirectory()) return []
    return [...(existsSync(join(path, 'index.html')) ? [path] : []), ...pages(path)]
  })
}

// /v/<latest>/ repeats / and names it as canonical, so only / is listed.
const versions = readdirSync(join(out, 'v')).sort((a, b) =>
  a.localeCompare(b, 'en', { numeric: true })
)
const latest = `/v/${versions.at(-1)}/`
const urls = ['/', ...pages(out).map(dir => `/${relative(out, dir)}/`)].filter(
  p => p !== latest && !/\/rev-\d+\//.test(p)
)
writeFileSync(
  join(out, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(p => `  <url><loc>${NOTATION_ORIGIN}${p}</loc></url>`)
    .join('\n')}\n</urlset>\n`
)
// The security headers, and /_astro/ cached forever (Astro fingerprints it), as
// randsum.dev (public/_headers) and app.randsum.dev (app-public/_headers) do.
// The conformance files and badges are data other sites and tools fetch, so
// any origin may read them.
writeFileSync(
  join(out, '_headers'),
  "/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Content-Security-Policy: frame-ancestors 'self'\n\n/_astro/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/conformance/*\n  Access-Control-Allow-Origin: *\n\n/badges/*\n  Access-Control-Allow-Origin: *\n"
)
writeFileSync(
  join(out, 'robots.txt'),
  `User-agent: *\nAllow: /\n\nSitemap: ${NOTATION_ORIGIN}/sitemap.xml\n`
)

rmSync(spec, { recursive: true, force: true })
console.log(`build-notation: wrote dist-notation/ for notation.randsum.dev (${urls.length} pages)`)
