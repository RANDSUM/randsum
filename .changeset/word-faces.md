---
"@randsum/roller": minor
"@randsum/games": patch
"@randsum/mcp": minor
"@randsum/ui": patch
---

- Dice with words on their faces, such as `2d{fire,ice}`, say what they show. The MCP `roll` tool adds `faces` to the pool, the roller and the roll card show the words in place of a total that means nothing, and `wordFaces(record)` in `@randsum/roller/results` returns them.
- `optionsToNotation` writes a `sides` array as a custom die: `{ sides: [2, 3, 5] }` is `1d{2,3,5}`, where it was `1d3`. A face that notation cannot hold, such as one with a comma, throws a `NotationParseError`.
- `suggestNotationFix` returns only valid notation that keeps every part of the roll, or `undefined`. It now reads spellings from other dice tools: `4d6dl1` becomes `4d6L`, `4d6r<2` becomes `4d6R{<2}`, `5d10>=7` becomes `5d10S{7}`.
- `@randsum/mcp/remote` exports `faultRecord`, an unexpected error's name, message and stack as an object for a log.
