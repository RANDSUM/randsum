// The rdn-conformance adapter for the roller's core: one JSON request per line on
// stdin, one JSON response per line on stdout (spec Section 11.3.1).
import { createInterface } from 'node:readline'
import { respond } from './respond'

const lines = createInterface({ input: process.stdin, crlfDelay: Number.POSITIVE_INFINITY })
for await (const line of lines) {
  if (line.trim() === '') continue
  const response = respond(JSON.parse(line))
  process.stdout.write(
    `${JSON.stringify(response).replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029')}\n`
  )
}
