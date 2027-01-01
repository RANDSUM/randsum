import fs from 'node:fs'
import type { APIRoute, GetStaticPaths } from 'astro'
import { conformanceFiles } from '../../../spec/conformanceFiles'

// notation.randsum.dev/conformance/v<version>.json for each version, claims-v<version>.json
// (the claims and claim tests), lexicon-v<version>.json (the tokens) and the schema each names, served
// verbatim from @randsum/notation-spec, the source of truth: every file the
// installed package carries (src/spec/conformanceFiles.ts). Each file's $id is
// that URL. Built under /spec/ like every spec page (src/spec/urls.ts).
export const getStaticPaths: GetStaticPaths = () =>
  Object.entries(conformanceFiles()).map(([file, source]) => ({
    params: { file },
    props: { body: fs.readFileSync(source, 'utf-8') }
  }))

export const GET: APIRoute<{ body: string }> = ({ props }) =>
  new Response(props.body, { headers: { 'Content-Type': 'application/json; charset=utf-8' } })
