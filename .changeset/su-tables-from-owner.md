---
'@randsum/games': major
'@randsum/mcp': major
---

Salvage Union's tables now come from salvageunion.io instead of a copy baked into RANDSUM (the copy had fallen 36 tables behind).

- `@randsum/games/salvageunion`: `roll({ tableName, tables })` takes the table list. New `TABLES_URL`, `loadTables(fetchImpl?)` (fetches the list) and `tableNames(tables)`; `ROLL_TABLE_ENTRIES`, `VALID_TABLE_NAMES` and the bare-string `roll('Core Mechanic')` form are gone.
- Any `remoteTableLookup` spec now generates the same shape: no data is fetched or embedded at codegen, and `generateCode(spec)` takes no options (`GenerateCodeOptions` is gone).
- `@randsum/mcp`: `roll_game` for Salvage Union reads the tables from salvageunion.io, cached for an hour, so `rollGame` and `rollGameWithRecords` (and `@randsum/mcp/remote`'s `rollGame`) are now async, and `roll_game` is marked `openWorldHint: true`.
