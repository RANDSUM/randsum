---
'@randsum/roller': minor
'@randsum/games': minor
'@randsum/mcp': minor
---

Every roll step now describes itself in one plain sentence, the wording RDN's Descriptions profile will standardise: "Drop the lowest die", "Reroll dice showing less than 3, at most 1 die", "Count dice showing 7 or more", "Roll 4 Fate dice". Dice that a step selects read "showing N", "N or more", "more than N", "N or less" or "less than N". A pool group's steps name members ("Keep the highest member"). Only the text changes; the shape of `roll()`'s output does not.
