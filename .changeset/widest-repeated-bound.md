---
'@randsum/roller': patch
'@randsum/games': patch
'@randsum/mcp': patch
---

A condition operator written more than once, as in `4d6D{>=3,>=5}`, now keeps its widest bound in the roll's description, its options object and its canonical notation (`Drop dice showing 3 or more`, `4d6D{>=3}`), matching the dice it actually drops. Before, the last one written was shown, so `4d6D{>=3,>=5}` read "5 or more" and validated to `4d6D{>=5}`. Rolled results do not change.
