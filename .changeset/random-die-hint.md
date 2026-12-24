---
'@randsum/roller': minor
'@randsum/games': minor
'@randsum/mcp': minor
---

`roll()` now tells its random source which die each draw is for: a `randomFn` receives a `RandomDie` (`{ sides, faces? }`, with `faces` on a Fate or zero-bias die). A random function that takes no argument works as before. `createReplayRandom(values)` on `@randsum/roller/random` builds on it: it replays known die values in the order drawn, whatever die each is for, so one queue serves `1d20+4dF`.

`U` now fails at once when an explosion has grown the pool past the die's size, instead of drawing rerolls that cannot succeed.
