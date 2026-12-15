---
'@randsum/ui': minor
---

`@randsum/ui` no longer names the SRD.town kit: the optional `@srdtown/ui` peer is gone, and `@randsum/ui/ssr` no longer imports `@srdtown/ui/ssr`. Kith.town (the kit's new name) uses RANDSUM, never the other way round. To server-render Kith.town tags alongside the dice in one call, import `@kithtown/ui/ssr` before `renderToString`. The roller still takes a page's `--st-*` theme roles where its `--rsui-*` tokens are unset.
