---
'@randsum/roller': minor
'@randsum/games': minor
'@randsum/mcp': patch
---

New `@randsum/roller/results` subpath: `removedDice(record)` lists the dice a modifier took away, `diceMaximum(result)` is the most a roll's dice could show (for critical damage), and `exceedsLimits(notation, { maxDice, maxSides, maxLength })` says why a notation is too large for a public surface.
