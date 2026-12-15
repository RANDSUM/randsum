import { describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { sitemapUrls } from '@kithtown/astro'

const testDir = path.dirname(fileURLToPath(import.meta.url))
const rootLlmsTxt = path.resolve(testDir, '../../../llms.txt')
const builtLlmsTxt = path.resolve(testDir, '../dist/llms.txt')
const builtDir = path.resolve(testDir, '../dist')

describe('llms.txt', () => {
  test('the repo-root source documents the HTTP roll endpoint', () => {
    expect(fs.readFileSync(rootLlmsTxt, 'utf-8')).toContain('api.randsum.dev/v1')
  })

  // kithtown() writes it after starlight-page-actions' page list. Runs after `bun run build`.
  test.skipIf(!fs.existsSync(builtLlmsTxt))(
    'the built file is the root text, then every page the sitemap lists',
    async () => {
      const built = fs.readFileSync(builtLlmsTxt, 'utf-8')
      const root = fs.readFileSync(rootLlmsTxt, 'utf-8').trimEnd()
      expect(built.startsWith(`${root}\n\n## Documentation Pages\n\n`)).toBe(true)
      expect(built.match(/^# /gm)).toHaveLength(1)
      const pages = built.split('## Documentation Pages\n\n')[1]?.trim().split('\n') ?? []
      expect(pages).toEqual((await sitemapUrls(builtDir)).map(url => `- ${url}`))
      expect(built).not.toContain('/app-shell/')
      expect(built).not.toContain('randsum.dev/spec/')
    }
  )
})
