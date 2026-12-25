---
'@randsum/roller': minor
'@randsum/games': minor
'@randsum/mcp': minor
---

Roller now claims RDN 0.15.0 and reads more of other dice tools' spellings, each the same as an RDN modifier: `ro` and `ro<3` (reroll once), `pl`/`ph` (drop lowest and highest), `p<3` (drop matching dice), `e6` (explode), `ra6` (explode at most one new die), `mi2`/`ma5` (cap), a bare `s` (sort ascending), `!>4`, `!!=6` and `!p>=5` (explode, compound and penetrate on a condition), and a bare condition such as `4d6>=4` or `{4d6,3d8}>=10` (count). `4d6ro` and `4d6sx`, errors before, now roll. Errors added: `1d6e7` and the other explosion spellings on a face the die doesn't have, and a bare condition straight after an explosion without braces (`4d6!o>4`), which could mean either.
