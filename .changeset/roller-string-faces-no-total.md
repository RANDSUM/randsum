---
'@randsum/roller': major
---

`total` is now `number | null`: dice with string faces (`2d{hit,miss}`) report `total: null`, and so do their records' `total` and `appliedTotal`, instead of a sum of face positions (RDN Section 4.2). Read their faces from `values`. `roll()` with no argument now throws `ValidationError` instead of returning a total of 0, and its overloads require at least one argument. `createReplayRandom` and the modifier registry throw `RollError` instead of a plain `Error`. The JSDoc and README say that `rolls` holds one record per die expression (with its sign in `parameters.arithmetic`) and that arithmetic between die expressions is only in `expressions`. Node.js 20 or later is required (`engines.node >=20.0.0`), since the lexer uses `String.prototype.isWellFormed`.
