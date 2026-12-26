---
'@randsum/mcp': major
---

The `roll` tool's `total`, and each pool's `total`, are `null` for dice with words on their faces (`2d{fire,ice}`), which have no total; the output schema says so. A Salvage Union table fetch that hangs now times out and is retried on the next roll. Node.js 20 or later is required.
