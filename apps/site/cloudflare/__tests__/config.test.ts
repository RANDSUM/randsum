import { describe, expect, test } from 'bun:test'
import config from '../cloudflare.config'
import wranglerConfig from '../wrangler.config'

type WorkerFn = (ctx: { isPreview: boolean; mode: string | undefined }) => Record<string, unknown>

const worker = (mode: string | undefined): Record<string, unknown> => {
  const resolve = config.worker as WorkerFn
  return resolve({ isPreview: false, mode })
}

const assets = (mode: string | undefined): unknown => {
  const resolve = wranglerConfig as (ctx: { isPreview: boolean; mode: string | undefined }) => {
    assetsDirectory?: string
  }
  return resolve({ isPreview: false, mode }).assetsDirectory
}

describe('site Workers', () => {
  // A host left out of `domains` is one a deploy could detach, so each Worker
  // names every host it serves today.
  test.each([
    ['site', 'randsum-site', ['randsum.dev', 'www.randsum.dev'], '../dist'],
    ['notation', 'randsum-rdn', ['notation.randsum.dev'], '../dist-notation'],
    ['app', 'randsum-app', ['app.randsum.dev'], '../dist-app']
  ])('--mode %s deploys %s to its hosts from its own assets', (mode, name, domains, dir) => {
    const resolved = worker(mode)
    expect(resolved['name']).toBe(name)
    expect(resolved['domains']).toEqual(domains)
    expect(resolved['workersDev']).toBe(false)
    expect(resolved['previewUrls']).toBe(false)
    expect(assets(mode)).toBe(dir)
  })

  test('only the site runs a script', () => {
    expect(worker('site')['entrypoint']).toBe('../src/worker.ts')
    expect(worker('notation')['entrypoint']).toBeUndefined()
    expect(worker('app')['entrypoint']).toBeUndefined()
  })

  test('a missing or unknown mode is refused rather than deploying the site', () => {
    expect(() => worker(undefined)).toThrow('Unknown mode')
    expect(() => worker('staging')).toThrow('Unknown mode')
    expect(() => assets(undefined)).toThrow('Unknown mode')
  })
})
