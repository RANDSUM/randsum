// Roller's RDN conformance adapter, run by `bun run conformance`:
//
//   rdn-conformance --level 4 --require-claims -- bun __tests__/spec/adapter/adapter.ts
//
// One JSON request per line in on stdin, one JSON response per line out on stdout.
import { createInterface } from 'node:readline'
import type { VectorRequest } from '@randsum/notation-spec'
import { evaluate } from './evaluate'

for await (const line of createInterface({ input: process.stdin })) {
  if (line.trim() === '') continue
  const request = JSON.parse(line) as VectorRequest
  process.stdout.write(`${JSON.stringify(evaluate(request))}\n`)
}
