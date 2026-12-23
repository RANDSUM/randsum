---
'@randsum/roller': minor
'@randsum/games': minor
'@randsum/mcp': minor
'@randsum/notation-spec': minor
---

Rolls written in Foundry VTT's dice notation now work as written. `kh` keeps the highest dice, so `2d20kh1` rolls advantage; it used to keep the lowest. Foundry's `d`, `dl`, `dh`, `r`, `rr`, `x`, `min`, `max`, `cs`, `cf`, `df`, `even`, `odd` and `ms` read as the RANDSUM modifiers that do the same thing, and a roll's notation shows the RANDSUM form. Foundry modifiers RANDSUM has no equivalent for (`xo`, `x5=10`, `sf`) are an error. A trailing `xN` is still the repeat operator. The notation spec moves to 0.9.0 rev. 8, with section 8.9 and vectors 108 to 118.
