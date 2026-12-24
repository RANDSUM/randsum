#!/usr/bin/env node
/**
 * rdn-conformance: run the RDN conformance vectors against any implementation.
 *
 *   rdn-conformance [--vectors <file>] [--claims <file>] [--no-claims] [--require-claims]
 *                   [--level <n>] [--json] [--timeout <ms>] -- <adapter command...>
 *
 * The adapter is a process in any language. The runner writes one JSON request per
 * line to its stdin and reads one JSON response per line from its stdout (see the
 * README's "Adapter protocol"). It runs the vectors, which decide the level, then
 * the claim tests, which report each claim of the spec. Exit code 0 when the
 * requested level (or, without --level, Level 1) is reached and, with
 * --require-claims, every claim test passes; 1 when not; 2 on a usage error.
 */
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { LEVELS } from './levels'
import {
  type AdapterResponse,
  type Evaluate,
  formatReport,
  jsonLine,
  runConformance
} from './runner'
import { formatClaimsReport, runClaims } from './claims'
import type { ClaimsFile, ConformanceFile } from './types'
import bundled from '../vectors/v0.11.0.json' with { type: 'json' }
import bundledClaims from '../claims/v0.11.0.json' with { type: 'json' }

interface Options {
  readonly vectors?: string
  readonly claims?: string
  readonly runClaims: boolean
  readonly requireClaims: boolean
  readonly level: number
  readonly json: boolean
  readonly timeout: number
  readonly command: readonly string[]
}

const USAGE = `Usage: rdn-conformance [--vectors <file>] [--claims <file>] [--no-claims] [--require-claims]
                      [--level <1-4>] [--json] [--timeout <ms>] -- <adapter command...>

Runs the RANDSUM Dice Notation conformance vectors, then the claim tests, against
an adapter process.
The adapter reads one JSON request per line on stdin and writes one JSON response
per line on stdout. See https://github.com/RANDSUM/notation-spec#adapter-protocol`

function usage(message: string): never {
  process.stderr.write(`${message}\n\n${USAGE}\n`)
  process.exit(2)
}

function parseArgs(argv: readonly string[]): Options {
  const split = argv.indexOf('--')
  const flags = split === -1 ? argv : argv.slice(0, split)
  const command = split === -1 ? [] : argv.slice(split + 1)
  const value = (name: string): string | undefined => {
    const i = flags.indexOf(name)
    if (i === -1) return undefined
    const next = flags[i + 1]
    if (next === undefined || next.startsWith('--')) usage(`${name} needs a value`)
    return next
  }
  if (flags.includes('--help') || flags.includes('-h')) {
    process.stdout.write(`${USAGE}\n`)
    process.exit(0)
  }
  const level = Number(value('--level') ?? '1')
  if (!LEVELS.some(l => l.level === level)) usage('--level must be 1, 2, 3 or 4')
  const timeout = Number(value('--timeout') ?? '5000')
  if (!Number.isFinite(timeout) || timeout <= 0) usage('--timeout must be a positive number')
  if (command.length === 0) usage('Give the adapter command after --')
  const vectors = value('--vectors')
  const claims = value('--claims')
  const runClaims = !flags.includes('--no-claims')
  if (!runClaims && flags.includes('--require-claims')) {
    usage('--require-claims needs the claim tests: drop --no-claims')
  }
  return {
    ...(vectors === undefined ? {} : { vectors }),
    ...(claims === undefined ? {} : { claims }),
    runClaims,
    requireClaims: flags.includes('--require-claims'),
    level,
    json: flags.includes('--json'),
    timeout,
    command
  }
}

/** Spawn the adapter and evaluate requests over its stdio, one line each way. */
function adapterProcess(
  command: readonly string[],
  timeout: number
): { readonly evaluate: Evaluate; readonly close: () => void } {
  const [bin, ...args] = command
  if (bin === undefined) usage('Give the adapter command after --')
  const child = spawn(bin, args, { stdio: ['pipe', 'pipe', 'inherit'] })
  const waiting: ((line: string | Error) => void)[] = []
  const buffered: string[] = []
  const exited: { error?: Error } = {}

  const deliver = (line: string | Error): void => {
    const next = waiting.shift()
    if (next !== undefined) next(line)
    else if (typeof line === 'string') buffered.push(line)
  }
  // Lines end at LF (JSON Lines), never at U+2028 or U+2029, which JSON allows raw
  // and which some line readers, Bun's readline among them, treat as line ends.
  const pending = { text: '' }
  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk: string) => {
    const parts = (pending.text + chunk).split('\n')
    pending.text = parts.pop() ?? ''
    for (const part of parts) {
      const line = part.endsWith('\r') ? part.slice(0, -1) : part
      if (line.trim() !== '') deliver(line)
    }
  })
  const fail = (error: Error): void => {
    exited.error = error
    for (const next of waiting.splice(0)) next(error)
  }
  child.on('error', error => fail(new Error(`could not start the adapter: ${error.message}`)))
  child.on('exit', code => fail(new Error(`the adapter exited (code ${String(code)})`)))
  // A write after the adapter has closed its input fails with EPIPE on this stream;
  // without a listener that error would crash the runner before it prints a report.
  child.stdin.on('error', error =>
    fail(new Error(`the adapter closed its input: ${error.message}`))
  )

  const nextLine = (): Promise<string> =>
    new Promise((resolve, reject) => {
      const ready = buffered.shift()
      if (ready !== undefined) return resolve(ready)
      if (exited.error !== undefined) return reject(exited.error)
      const timer = setTimeout(() => {
        const i = waiting.indexOf(receive)
        if (i !== -1) waiting.splice(i, 1)
        reject(new Error(`no response within ${timeout}ms`))
      }, timeout)
      const receive = (line: string | Error): void => {
        clearTimeout(timer)
        if (typeof line === 'string') resolve(line)
        else reject(line)
      }
      waiting.push(receive)
    })

  const evaluate: Evaluate = async request => {
    if (exited.error !== undefined) throw exited.error
    child.stdin.write(jsonLine(request))
    const line = await nextLine()
    const parsed: unknown = JSON.parse(line)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error(`expected a JSON object, got ${line}`)
    }
    const response = parsed as AdapterResponse
    if (response.id !== undefined && response.id !== request.id) {
      throw new Error(`answered vector ${response.id} when asked for ${request.id}`)
    }
    return response
  }

  return {
    evaluate,
    close: () => {
      child.removeAllListeners('exit')
      child.stdin.end()
      setTimeout(() => child.kill(), 1000).unref()
    }
  }
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2))
  const file = (
    options.vectors === undefined ? bundled : JSON.parse(readFileSync(options.vectors, 'utf8'))
  ) as ConformanceFile
  const claimsFile = (
    options.claims === undefined ? bundledClaims : JSON.parse(readFileSync(options.claims, 'utf8'))
  ) as ClaimsFile
  const adapter = adapterProcess(options.command, options.timeout)
  const { report, claims } = await (async () => {
    const report = await runConformance(file, adapter.evaluate)
    const claims = options.runClaims ? await runClaims(claimsFile, adapter.evaluate) : undefined
    return { report, claims }
  })().finally(adapter.close)
  process.stdout.write(
    options.json
      ? `${JSON.stringify(claims === undefined ? report : { ...report, claims }, null, 2)}\n`
      : `${formatReport(report)}${claims === undefined ? '' : `\n${formatClaimsReport(claims)}`}`
  )
  const claimsOk = !options.requireClaims || claims?.passed === true
  process.exitCode = report.highestLevel >= options.level && claimsOk ? 0 : 1
}

await main()
