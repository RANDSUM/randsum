#!/usr/bin/env bun

/**
 * Plugin Evals
 *
 * Usage: bun run eval:plugin [claude plugin eval options, e.g. --runs 1]
 *
 * Runs the cases in evals/randsum-plugin/ against plugins/randsum: does Claude
 * roll with the tool, leave an odds question alone, and admit a failed roll?
 * `claude plugin eval` only reads cases inside a plugin, and a published plugin
 * should not carry them, so this copies both into a temporary folder first.
 *
 * It spends your own Claude allowance, so it is run by hand, before a change to
 * a skill's wording, and never in CI. The dice tools are mocked: nothing reaches
 * the API.
 *
 * Exit codes: those of `claude plugin eval`; 0 when every case passed.
 */

import { cpSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MAX_COST_USD = '5'

const root = join(import.meta.dir, '..')
const work = mkdtempSync(join(tmpdir(), 'randsum-plugin-eval-'))
const plugin = join(work, 'randsum')

cpSync(join(root, 'plugins/randsum'), plugin, { recursive: true })
cpSync(join(root, 'evals/randsum-plugin'), join(plugin, 'evals'), { recursive: true })

const { exitCode } = Bun.spawnSync(
  [
    'claude',
    'plugin',
    'eval',
    plugin,
    '--trust-plugin',
    '--no-publish',
    '--max-cost-usd',
    MAX_COST_USD,
    ...process.argv.slice(2)
  ],
  { stdio: ['inherit', 'inherit', 'inherit'] }
)

console.log(`\nThe reports are in ${join(plugin, 'evals/results')}.`)

process.exit(exitCode)
