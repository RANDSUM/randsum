---
'@randsum/ui': major
---

`RollResult.total` and `HistoryEntry.total` are `number | null`: a roll of word dice (`2d{fire,ice}`) has no total, and the readout, history and roll steps show its faces instead. The MCP app card now renders such a roll rather than ignoring it. Node.js 20 or later is required.
