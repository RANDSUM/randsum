---
'@randsum/roller': major
---

Roller now implements RANDSUM Dice Notation 1.0.0 at Level 4 with every profile.

- New rounding functions `floor(…)`, `ceil(…)`, `round(…)` and `abs(…)`. Inside the first three, `/` divides exactly: `floor((1d20-10)/2)` is a D&D ability modifier. A function is an operand like any other, and its step appears in the roll's records and description.
- Count conditions take weights: `6d10#{>=7,10*2}` counts a 10 twice.
- Removed: the geometric die `gN` and Total Multiply `**`. Both now throw a `NotationParseError`. Write `1d6!!` for a die that rolls again on its highest face, and `(2d6+3)*2` for `2d6+3**2`. The `GeometricDieNotation` type and the `multiplyTotal` record key are gone.
- Keep and Drop after a pool group of one member (`{4d6+2d8}K`) now throw, since there is nothing to choose between.
