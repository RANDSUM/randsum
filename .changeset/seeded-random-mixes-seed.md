---
'@randsum/roller': minor
'@randsum/games': minor
'@randsum/mcp': minor
'@randsum/ui': minor
'@randsum/discord': minor
---

`createSeededRandom` (and the MCP `roll` tool's `seed`) now gives unrelated rolls for nearby seeds. It was a bare linear congruential generator, so seeds 0 to 19 all rolled a 2 on `1d6`, and consecutive seeds gave almost the same dice. It now mixes the seed with SplitMix32 into sfc32 and returns 53 random bits per number. The same seed still always gives the same rolls, but not the rolls it gave before this release: a seed stored or shared before it rolls different dice now.
