import type { APIRoute, GetStaticPaths } from 'astro'
import schema from '@randsum/notation-spec/schema/conformance.schema.json?raw'
import claimsSchema from '@randsum/notation-spec/schema/claims.schema.json?raw'
import claims0100 from '@randsum/notation-spec/claims/v0.10.0.json?raw'
import claims0110 from '@randsum/notation-spec/claims/v0.11.0.json?raw'
import v090 from '@randsum/notation-spec/vectors/v0.9.0.json?raw'
import v0100 from '@randsum/notation-spec/vectors/v0.10.0.json?raw'
import v0110 from '@randsum/notation-spec/vectors/v0.11.0.json?raw'

// notation.randsum.dev/conformance/v<version>.json for each version, claims-v<version>.json
// (the claims and claim tests) and the schema each names, served
// verbatim from @randsum/notation-spec, the source of truth. Each file's $id is
// that URL. Built under /spec/ like every spec page (src/spec/urls.ts).
const FILES: Record<string, string> = {
  'v0.9.0.json': v090,
  'v0.10.0.json': v0100,
  'v0.11.0.json': v0110,
  'conformance.schema.json': schema,
  'claims-v0.10.0.json': claims0100,
  'claims-v0.11.0.json': claims0110,
  'claims.schema.json': claimsSchema
}

export const getStaticPaths: GetStaticPaths = () =>
  Object.entries(FILES).map(([file, body]) => ({ params: { file }, props: { body } }))

export const GET: APIRoute<{ body: string }> = ({ props }) =>
  new Response(props.body, { headers: { 'Content-Type': 'application/json; charset=utf-8' } })
