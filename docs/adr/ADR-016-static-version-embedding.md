# ADR-016: Per-Version Static Pages for Spec Versioning

## Status

Accepted (amended — originally proposed all-in-one-page embedding, revised to per-version pages for LLM friendliness; amended again to generate `llms.txt` and `llms-full.txt` from the specs collection instead of committing them; amended a third time when the spec moved to `randsum.dev/spec`, so the root and the latest version page both carry `rel=canonical` to `/spec/v/<latest>/`; amended a fourth time so both carry `rel=canonical` to `/spec/` instead, keeping links and rankings on the shared address across releases, with older versions canonical to themselves and only `/spec/` in the sitemap)

## Context

`notation.randsum.dev` needs to display multiple versions of the RANDSUM Dice Notation Specification. Readers consulting an older version (e.g., to understand what a library pinned to v1.0 implements) should navigate to that version without leaving the site.

Additionally, the site must be **LLM-friendly**: a language model reading a spec URL should see only the content for that version, not all versions interleaved.

Three approaches were evaluated:

### Option A: SSR with query parameter routing

A server-side rendered Astro app reads `?v=` from the request, fetches the corresponding spec version, and renders it. Rejected because the spec site is `output: 'static'` — SSR requires an adapter and serverless runtime, which is infrastructure overengineering for a spec viewer.

### Option B: Separate static pages per version

Generate one page per version via Astro dynamic routes: `src/pages/v/[version].astro` produces `/v/0.9.0/index.html` (and `/v/<next>/index.html` as versions are added). The root `index.astro` renders the latest version directly. Each URL contains only that version's content.

### Option C: All versions embedded in one page, toggled client-side

All version content rendered into a single `index.html` with `<div data-version="1.0" hidden>` containers toggled by JavaScript.

This was the original proposal. It was rejected because:
- **LLM unfriendly**: Crawlers and LLMs see ALL versions in the HTML, regardless of which is displayed. An LLM asked to "read the spec at notation.randsum.dev" would ingest all versions simultaneously, creating confusion.
- **No per-version canonical URL**: There is no way to link to a specific version with a clean URL that serves only that version's content.
- **SEO concerns**: Hidden content in the DOM is visible to search engine crawlers.

## Decision

`apps/rdn/` uses **Option B**: one static page per version, generated at build time via Astro dynamic routes.

The implementation contract:

- `src/content/specs/` contains one markdown file per version, authored directly in this directory — currently `v0.9.0.md`. Adding a version means adding a markdown file here; there is no copy step from elsewhere in the repo.
- `src/content.config.ts` defines the `specs` content collection via a `glob` loader over `src/content/specs/*.md`. Its `generateId` strips the leading `v` and the `.md` extension, so `v0.9.0.md` becomes the content-entry ID `0.9.0`.
- `src/pages/v/[version].astro` is a dynamic route whose `getStaticPaths()` maps each collection entry to `params: { version: entry.id }`, generating one page per version (e.g. `/v/0.9.0/`).
- `src/pages/index.astro` renders the latest version directly (same layout, no redirect). `src/utils/versions.ts` provides `getVersions()` / `getLatestVersion()` / `isLatestVersion()` for version-aware sorting and selection.
- The version dropdown is a set of `<a>` links between pages — standard navigation, no client-side routing needed.
- Non-latest versions display a banner (`VersionBanner.astro`): "You are viewing an older version of this specification. [View latest]"
- `src/pages/llms.txt.ts` serves a brief description and a link to the latest spec, and `src/pages/llms-full.txt.ts` serves the latest spec's Markdown body for LLM consumers. Both are static endpoints that read the `specs` collection at build time. They replaced committed copies under `public/`, whose full-text file fell months behind the spec it claimed to be.

The conformance vectors are hand-authored and live with the engine they specify. `packages/roller/spec/vectors.ts` defines `CONFORMANCE_FILE` (the canonical vector set). The site's `conformance:gen` script (`conformance-gen.ts`) serializes it with a stable key order to `public/conformance/v0.9.0.json`; it does not run `@randsum/roller`. `conformance:check` regenerates it in memory and fails if it differs from the file, or if `public/conformance/` holds any file the generator did not write, so the published JSON cannot drift from `vectors.ts`. It runs in the site's `check`, so CI runs it as well as pre-push. The engine check is the roller test `packages/roller/__tests__/spec/conformance-vectors.test.ts`, which runs each vector through `roll()`.

**Addendum (2026-10-31): the spec gets its own package.** The spec Markdown, the conformance vectors and a conformance runner moved to `packages/notation-spec` (`@randsum/notation-spec`), which is mirrored to github.com/RANDSUM/notation-spec as the spec's standalone home. The paths above are historical. Now: the `specs` collection's glob loader reads `packages/notation-spec/spec/`; the vectors are a hand-edited JSON file, `packages/notation-spec/vectors/v0.9.0.json`, and its tests check the stored `conformanceLevels` against each vector's level; the site serves that file verbatim from `src/pages/conformance/[file].ts`, so there is no generator or `conformance:check` to drift; and the engine check runs every vector through the runner's reference adapter for `@randsum/roller` (`packages/notation-spec/__tests__/runner.test.ts`). The per-version page contract above is unchanged.

**Addendum (2026-12-24): the spec moves to its own repository.** github.com/RANDSUM/notation-spec is now the spec's source of truth: spec text, vectors, claims and runner are edited, tested and released there as `@randsum/notation-spec`, and `packages/notation-spec` and its mirror sync are gone. The site reads the published package from `node_modules`, and roller runs `rdn-conformance` against itself in its `check`.

## Consequences

### Positive

- **LLM-friendly**: Each URL serves exactly one version. Crawlers, LLMs, and screen scrapers see clean, unambiguous content.
- **Per-version canonical URLs**: `notation.randsum.dev/v/1.0` is a stable, shareable, bookmarkable link.
- **No JavaScript required for version display**: Content renders server-side (at build time). JS-disabled browsers see the full spec.
- **SEO-clean**: No hidden content in the DOM.
- **Scales indefinitely**: Adding a version adds a page, not payload to every page.

### Negative

- **Version switching requires a page load**: Unlike the client-side toggle approach, switching versions navigates to a new page. For a spec viewer with infrequent version switching, this is acceptable.
- **Slightly more complex build**: Astro dynamic routes with `getStaticPaths()` are well-documented but add a layer vs a single `index.astro`.

## References

- ADR-017: Vanilla TypeScript for Client Interactivity
- github.com/RANDSUM/notation-spec `spec/` — versioned spec storage, published in `@randsum/notation-spec`
- `apps/site/src/content.config.ts` — `specs` content collection and ID generation
- github.com/RANDSUM/notation-spec `vectors/` — the conformance vectors
- `apps/site/src/pages/conformance/[file].ts` — serves the vectors and their schema
- ADR-015 addendum — why the spec moved from `apps/rdn` into `apps/site`
