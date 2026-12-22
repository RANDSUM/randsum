import { defineWranglerConfig } from 'wrangler/experimental-config'

// Bundler options for the Wrangler build that `cf deploy` delegates to. The
// Worker itself is declared in cloudflare.config.ts.
export default defineWranglerConfig({
  uploadSourceMaps: true
})
