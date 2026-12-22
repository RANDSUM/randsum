import { bindings, type CloudflareConfig, defineConfig } from 'cf/config'

// The three Workers apps/site deploys, one per `--mode`:
//
//   cf deploy --mode site      randsum.dev (and www), the docs site
//   cf deploy --mode notation  notation.randsum.dev, the notation spec
//   cf deploy --mode app       app.randsum.dev, the installable Roller
//
// They live here, in their own workspace, rather than beside astro.config.mjs:
// cf detects Astro there, hands the build to `astro build` and then expects an
// Astro adapter's output, but the site is plain `output: 'static'` with no
// adapter. From this folder cf hands the build to Wrangler instead, which takes
// the assets `bun run build` already wrote (see wrangler.config.ts). Run that
// build first; nothing here rebuilds the site.
//
// Every Worker turns off its workers.dev and preview URLs, so each host is the
// only copy of what it serves.
const COMPATIBILITY_DATE = '2026-12-07'

const config: CloudflareConfig = defineConfig({
  worker: ({ mode }) => {
    if (mode === 'app') {
      // Static assets only, no script, so every request is served free from
      // the assets binding. dist-app/ is written by scripts/build-app.ts: the
      // app shell Astro builds with the site, lifted to the root, plus the
      // manifest, service worker and icons from app-public/. randsum.dev/app/
      // is the app's product page.
      return {
        name: 'randsum-app',
        compatibilityDate: COMPATIBILITY_DATE,
        domains: ['app.randsum.dev'],
        workersDev: false,
        previewUrls: false,
        observability: { enabled: true },
        // One page: any unknown path (an old bookmark, a redirect that kept
        // its path) opens the app rather than a bare 404.
        assets: { notFoundHandling: 'single-page-application' }
      }
    }
    if (mode === 'notation') {
      // Static assets only. dist-notation/ is written by
      // scripts/build-notation.ts: the spec pages Astro builds under /spec/,
      // lifted to the root, with their badges, conformance vectors and assets.
      // randsum.dev/spec/* and /conformance/* 301 here (public/_redirects).
      //
      // `name` is the Worker that has always served this host.
      return {
        name: 'randsum-rdn',
        compatibilityDate: COMPATIBILITY_DATE,
        domains: ['notation.randsum.dev'],
        workersDev: false,
        previewUrls: false,
        observability: { enabled: true },
        assets: { notFoundHandling: '404-page' }
      }
    }
    if (mode !== 'site') {
      throw new Error(`Unknown mode "${mode}": use --mode site, notation or app.`)
    }
    // randsum.dev. Static assets, which are free and unbilled, plus one script
    // (src/worker.ts) that runs only for `/__usage`, the anonymous page count
    // (`runWorkerFirst`); every other request never reaches it. Redirects live
    // in public/_redirects.
    return {
      name: 'randsum-site',
      compatibilityDate: COMPATIBILITY_DATE,
      entrypoint: '../src/worker.ts',
      domains: ['randsum.dev', 'www.randsum.dev'],
      workersDev: false,
      previewUrls: false,
      // Astro's own 404 page rather than Cloudflare's bare platform error.
      assets: { notFoundHandling: '404-page', runWorkerFirst: ['/__usage'] },
      env: {
        ASSETS: bindings.assets(),
        // Anonymous page counts (kithtown/worker/usage): a site, an event and
        // a route with ids taken out, nothing about the person.
        USAGE: bindings.analyticsEngineDataset({ name: 'randsum_site_usage' }),
        // At most 120 page counts a minute per address.
        USAGE_LIMIT: bindings.rateLimit({
          namespace: '1702',
          simple: { limit: 120, period: 60 }
        })
      }
    }
  }
})

export default config
