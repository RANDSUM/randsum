#!/usr/bin/env bun
/**
 * Compile `rdn-conformance` into standalone executables with `bun build --compile`,
 * one per platform, so roller authors in any language can run the vectors without
 * installing Node or Bun. Each binary embeds the Bun runtime, the runner and the
 * bundled vectors file.
 *
 *   bun run build:binaries                 # every target, into dist-bin/
 *   bun run build:binaries -- --host       # only the machine's own platform
 *   bun run build:binaries -- --out <dir>  # somewhere else
 *
 * The sync workflow attaches these to each RANDSUM/notation-spec release tag.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const TARGETS = [
  'bun-linux-x64',
  'bun-linux-arm64',
  'bun-darwin-x64',
  'bun-darwin-arm64',
  'bun-windows-x64'
] as const

const root = new URL('../', import.meta.url).pathname
const args = process.argv.slice(2)
const outFlag = args.indexOf('--out')
const outDir = outFlag === -1 ? join(root, 'dist-bin') : (args[outFlag + 1] ?? 'dist-bin')
const host = args.includes('--host')

const hostTarget = `bun-${process.platform === 'win32' ? 'windows' : process.platform}-${process.arch}`
const targets: readonly string[] = host ? [hostTarget] : TARGETS

mkdirSync(outDir, { recursive: true })

const failed = targets.filter(target => {
  const name = `rdn-conformance-${target.replace(/^bun-/, '')}${target.includes('windows') ? '.exe' : ''}`
  const outfile = join(outDir, name)
  const proc = Bun.spawnSync(
    [
      'bun',
      'build',
      '--compile',
      '--minify',
      `--target=${target}`,
      'src/cli.ts',
      '--outfile',
      outfile
    ],
    { cwd: root, stdout: 'inherit', stderr: 'inherit' }
  )
  if (proc.exitCode === 0) console.warn(`Wrote ${outfile}`)
  return proc.exitCode !== 0
})

if (failed.length > 0) {
  console.error(`build:binaries: failed for ${failed.join(', ')}`)
  process.exit(1)
}
