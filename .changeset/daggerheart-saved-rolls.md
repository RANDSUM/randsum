---
'@randsum/games': minor
'@randsum/mcp': patch
---

`@randsum/games/daggerheart` exports `announce(saved, input?)`: give it a roll's stored `total` and `result`, with the `difficulty` and `reaction` it was made with, and it returns the same `headline`, `success`, `margin` and `effects` the roll did, so an app can show a saved roll again without rebuilding them. A Daggerheart `modifier` may now be any integer from -100 to 100 (it was -30 to 30), so stacked Slayer Dice fit.
