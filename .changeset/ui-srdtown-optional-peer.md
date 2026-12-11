---
'@randsum/ui': minor
---

`@srdtown/ui` is now an optional peer dependency instead of a dependency, so installing `@randsum/ui` no longer installs the SrdTown kit. The theme fallbacks to the kit's `--st-*` roles are plain CSS and need nothing installed. `@randsum/ui/ssr` still renders `st-*` tags, so install `@srdtown/ui` beside it (as you already install `@lit-labs/ssr`). The peer range now accepts the kit's 1.x.
