import { defineWranglerConfig, type WranglerConfigExport } from 'wrangler/experimental-config'

// Bundler options for the Wrangler build that `cf deploy` delegates to. The
// Worker itself is declared in cloudflare.config.ts.
const config: WranglerConfigExport = defineWranglerConfig({
  uploadSourceMaps: true
})

export default config
