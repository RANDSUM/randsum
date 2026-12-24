---
'@randsum/roller': patch
'@randsum/games': patch
'@randsum/mcp': patch
---

Notation that ends in a very long run of whitespace no longer overflows the call stack in Node. Trimming now scans in a loop instead of recursing.
