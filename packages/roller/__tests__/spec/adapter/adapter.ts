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
  // U+2028 and U+2029 end a line for some readers: escape them (RDN Conformance C5)
  const json = JSON.stringify(evaluate(request))
  process.stdout.write(`${json.replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')}\n`)
}
