---
'@randsum/games': minor
'@randsum/mcp': patch
---

New `@randsum/games/tables` subpath: `rollTable` rolls on a table the caller owns (range keys like `'11-19'`, sparse tables that land on no row, summed dice such as 3d12), `rollColumnsTable` rolls a two-roll column table, and `findRow` and `rowBounds` read rows. Each takes `randomFn`.
