import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'
import { docsLoader } from '@astrojs/starlight/loaders'
import { docsSchema } from '@astrojs/starlight/schema'

// The document header (src/spec/components/SpecHead.astro) and the Markdown
// copies (src/spec/document.ts) read these; the body starts at the Abstract.
const SPEC_SCHEMA = z.object({
  title: z.string(),
  version: z.string(),
  revision: z.number().int().positive().optional(),
  status: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  editor: z.string()
})

// The notation spec is not a Starlight doc: /spec renders it through its own
// layout (src/spec/SpecLayout.astro, ADR-015). Its source is the
// @randsum/notation-spec package, released from github.com/RANDSUM/notation-spec
// and read here from node_modules. The ID drops the leading "v", so v0.9.0.md is served at /spec/v/0.9.0/.
const specs = defineCollection({
  loader: glob({
    pattern: 'v*.md',
    base: 'node_modules/@randsum/notation-spec/spec',
    generateId: ({ entry }) => entry.replace(/\.md$/, '').replace(/^v/, '')
  }),
  schema: SPEC_SCHEMA
})

// From RDN 1.0.0 the spec has two companion documents beside its core, in the
// package's spec/conformance/ and spec/guide/: RDN Conformance and the
// Implementer's Guide. The ID is "conformance/1.0.0", served at /v/1.0.0/conformance/.
const companions = defineCollection({
  loader: glob({
    pattern: '{conformance,guide}/v*.md',
    base: 'node_modules/@randsum/notation-spec/spec',
    generateId: ({ entry }) => entry.replace(/\.md$/, '').replace(/\/v/, '/')
  }),
  schema: SPEC_SCHEMA
})

export const collections = {
  docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),
  specs,
  companions
}
