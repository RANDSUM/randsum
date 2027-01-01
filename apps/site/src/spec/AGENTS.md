# Notation spec pages

The RANDSUM Dice Notation spec is served at its own host, `notation.randsum.dev`,
but built by this app. It is **not** a Starlight page (ADR-015): `apps/site/src/pages/spec/` are plain Astro pages
that render `apps/site/src/spec/SpecLayout.astro`, which has its own header, sidebar,
scroll-spy and share actions in vanilla `<script>` blocks (ADR-017), and the
spec's product colour as its accent. Never import `StarlightPage` there, and keep `apps/site/src/spec/spec.css`
imported only by `SpecLayout`, since its resets are global to the page.

- Hosting: Astro builds the pages under `/spec/`; `apps/site/scripts/build-notation.ts`
  (the last step of `bun run build`) lifts `dist/spec/` to the root of
  `dist-notation/`, adds `/_astro/`, the favicons, `robots.txt` and
  `sitemap.xml`, and deletes `dist/spec/`. `apps/site/cloudflare/cloudflare.config.ts` (`--mode notation`) serves
  `dist-notation/` as static assets from the `randsum-rdn` Worker, which holds the
  hostname's Custom Domain (`docs/operations.md`). randsum.dev's
  `apps/site/public/_redirects` 301s `/spec`, `/spec/*` and `/conformance/*` there.
- Links: a spec page links within the spec by its path on that host through
  `specPath()` (which adds `/spec` under `astro dev` only), names full URLs with
  `specUrl()`, and links to the rest of the site with `SITE_ORIGIN`, all from
  `apps/site/src/spec/urls.ts`. Never write `/spec/` into a spec page's links, and never a
  bare `/` for a site page: neither exists on the spec's host.
  `apps/site/__tests__/spec-build.test.ts` checks the built output.
- Versions come from the `@randsum/notation-spec` package's `spec/` (the `specs`
  collection's glob loader reads it from `node_modules`; the spec's source of truth is
  github.com/RANDSUM/notation-spec, so a spec change lands here by raising the version). `v0.9.0.md`
  has ID `0.9.0` and is served at `/v/0.9.0/`; `/` renders the latest
  inline, not as a redirect (ADR-016). Both name `https://notation.randsum.dev/` as
  canonical, only `/` opts into the Pagefind index, and the spec host's
  `sitemap.xml` leaves out `/v/<latest>/`. Older versions are canonical to themselves.
- `ModifierReference.astro` builds Appendix H from `@randsum/roller/docs`, so it
  renders only on the latest version.
- The page follows formal-spec conventions (W3C/IETF), not the site's
  marketing look: a document header (`SpecHead.astro`), a numbered table of
  contents (`SpecToc.astro`), a Source Serif body (`--rs-font-serif`), and
  section numbers, BCP 14 keywords, non-normative labels and note boxes
  marked by `apps/site/src/spec/specHtml.ts`. Sätteri takes no rehype plugins, so that
  is a string transform over `entry.rendered.html`. `apps/site/src/spec/sections.ts`
  groups headings for the sidebar; `apps/site/src/spec/document.ts` puts the front
  matter (title, version, revision, status, date, editor, all validated by
  `content.config.ts`) back on the Markdown for `llms-full.txt`.
- Conformance badges: `apps/site/src/pages/spec/badges/[version]/[badge].ts` serves a
  shields-style SVG per level at `/badges/v<version>/level-<n>.svg`,
  drawn by `apps/site/src/spec/badges.ts` in theme colours. `/conformance/`
  (`apps/site/src/pages/spec/conformance/index.astro`) explains how to claim a level and
  gives the embed snippets.
- `/llms.txt` and `/llms-full.txt` on the spec's host are built from the same entry.
- From RDN 1.0.0 a version has companion documents beside its core: the
  `companions` collection reads the conformance and guide folders of the
  package's spec folder, and `src/pages/spec/v/[version]/[document].astro` serves them at
  `/v/<version>/conformance/` and `/v/<version>/guide/`, each canonical to itself.
  Appendix H (the roller's quick reference) is added only to versions before 1.0.0.
- Code blocks go through Starlight's Expressive Code, which reads a few
  `--sl-color-*` names; `spec.css` maps them onto the spec's tokens.
- The theme script shares Starlight's `starlight-theme` key, but localStorage is
  per host, so the spec's host keeps its own choice.
- Conformance vectors: the package's `vectors/v<version>.json` are the
  source of truth. `apps/site/src/pages/spec/conformance/[...file].ts` serves it verbatim at
  `/conformance/v0.9.0.json`, with its schema at `/conformance/conformance.schema.json`;
  dialect overlays, `dialects/<name>/v<version>.json` in the package, at
  `/conformance/dialects/<name>-v<version>.json`.
