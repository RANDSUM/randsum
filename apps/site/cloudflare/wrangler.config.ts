import { defineWranglerConfig, type WranglerConfigExport } from 'wrangler/experimental-config'

// The assets each mode deploys, all written by apps/site's `bun run build`.
// The Workers themselves are declared in cloudflare.config.ts.
const ASSETS: Readonly<Record<string, string>> = {
  site: '../dist',
  notation: '../dist-notation',
  app: '../dist-app'
}

const config: WranglerConfigExport = defineWranglerConfig(({ mode }) => {
  const assetsDirectory = mode === undefined ? undefined : ASSETS[mode]
  if (assetsDirectory === undefined) {
    throw new Error(`Unknown mode "${mode}": use --mode site, notation or app.`)
  }
  return { assetsDirectory }
})

export default config
