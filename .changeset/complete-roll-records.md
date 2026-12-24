---
'@randsum/roller': minor
'@randsum/games': minor
'@randsum/mcp': minor
'@randsum/ui': minor
'@randsum/discord': minor
---

Roll records are complete for every kind of roll. `roll()` returns `expressions`, each argument's expression tree as it ran, with every node's notation and value, so parentheses, pool groups and dice times dice show how the dice reach the total. Each step of a record now holds `pool` (the dice after it, in order) and `origins` (where each die was before it), and a step that sets the total, such as Count, holds `total`. Nothing is removed.

`<randsum-roll-steps>`, the readout and the Claude roll card draw a workings row for each operation and pool group, and every die keeps its own lane even beside dice with the same value. `@randsum/discord` adds `renderWorkings(result)` for the same rows as a code block.
