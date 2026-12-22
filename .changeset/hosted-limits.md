---
"@randsum/mcp": minor
---

- Rolls are limited to 1,000 dice, 100 pools, 10,000 sides and 10,000 random draws, and `validate` reports notation over the first three as not valid.
- Salvage Union table names match whatever their capitals, and an unknown name comes back with the closest ones.
- Unexpected failures are logged to stderr. Mistakes in the input are not.
- `@randsum/mcp/remote` exports `errorCode` and `isCallerError`.
- The roll card uses Lit's production build, and results are sent as compact JSON.
