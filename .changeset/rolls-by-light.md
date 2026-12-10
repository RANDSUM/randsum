---
'@randsum/ui': patch
---

`<randsum-rolls-by>` no longer loads the roller's shared stylesheet chunk (about 26 KB), so a page that shows only the stamp downloads only the stamp. When it upgrades a server-rendered stamp whose link has keyboard focus, it gives focus back to the new link.
