---
'@randsum/games': minor
'@randsum/mcp': patch
---

Game rolls finish the job. Every game `roll()` takes `options?: { randomFn }` as its last argument, passed to every die it throws, so seeded rolls and deterministic tests need no mocks. Specs gain an `announce` block (headline per result, effects on named resources, success and margin against a target input), and Daggerheart uses it: `difficulty` and `reaction` inputs, and `headline`, `success`, `margin` and `effects` on the result. New exported types: `GameRollOptions`, `GameRollAnnouncement`.
