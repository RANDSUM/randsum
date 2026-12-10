---
'@randsum/ui': minor
---

`@randsum/ui` now extends `@srdtown/ui`. Every `--rsui-*` token falls back to the matching `--st-*` theme role, so a page themed for the kit themes the roller too. `@randsum/ui/ssr` renders `st-*` tags as well as `randsum-*` ones, and it now renders `<randsum-rolls-by>`, which it used to leave empty. The Rolls by RANDSUM stamp is now one line of the surrounding text tall (`1lh`), so it no longer adds height to a footer.
