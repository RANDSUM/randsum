---
"@randsum/roller": minor
"@randsum/games": patch
---

`@randsum/roller/results`: `exceedsLimits` can now limit the whole roll, with `maxTotalDice` and `maxPools` (both count repeats). The new `cappedRandom(maxDraws)` is a random source that throws a `RollError` once a roll has drawn too many numbers, so exploding and rerolled dice cannot run away.

A draw die (`DDN`) makes one random draw per die instead of shuffling the whole deck. Results are as random as before, but a seeded draw of fewer dice than the deck holds gives different values than in 5.1.
