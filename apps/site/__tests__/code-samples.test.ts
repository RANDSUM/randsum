import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { sampleFrom } from '../src/components/live-repl/sampleFrom'

const dist = join(import.meta.dir, '../dist')
const pages = existsSync(dist)
  ? readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter(file => file.endsWith('.html'))
  : []

const depth = (line: string): number => line.length - line.trimStart().length

/** Lines that open a bracket and are followed by a line no deeper than they are, comments aside. */
const flattened = (sample: string): readonly string[] => {
  const lines = sample.split('\n').filter(line => line.trim() !== '')
  return lines.filter((line, index) => {
    const next = lines[index + 1]
    return (
      next !== undefined &&
      /[{([]$/.test(line) &&
      !/^\s*(\/\/|#)/.test(line) &&
      !/^\s*[})\]]/.test(next) &&
      depth(next) <= depth(line)
    )
  })
}

// Runs after `bun run build`. MDX strips two spaces from each line of a
// multi-line attribute, which once flattened a quarter of the samples.
describe.skipIf(pages.length === 0)('code samples in the built pages', () => {
  const samples = pages.flatMap(page =>
    [...readFileSync(join(dist, page), 'utf8').matchAll(/\sdata-code="[^"]*"/g)].map(match => ({
      page,
      sample: sampleFrom(match[0])
    }))
  )

  test('are found', () => {
    expect(samples.length).toBeGreaterThan(100)
  })

  test('keep the indentation after an opening bracket', () => {
    const broken = samples.flatMap(({ page, sample }) =>
      flattened(sample).map(line => `${page}: ${line.trim()}`)
    )
    expect(broken).toEqual([])
  })
})
