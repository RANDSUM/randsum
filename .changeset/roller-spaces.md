---
"@randsum/ui": minor
"@randsum/mcp": patch
---

- The notation field drops the spaces people write around `+` and `-`, so `d20 + 5` rolls. Any other stray space is named in words.
- `quiet` on `<randsum-roller>` and its React, Vue, Svelte and Astro forms: results and hints change without being read out, for a page that rolls by itself.
