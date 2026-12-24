# RANDSUM Dice Notation

## Table of Contents

- [Overview](#overview)
- [Basic Syntax](#basic-syntax)
- [Special Dice](#special-dice)
  - [Geometric Die](#geometric-die-gn)
  - [Draw Die](#draw-die-ddn)
- [Modifiers](#modifiers)
  - [Basic Arithmetic](#basic-arithmetic)
  - [Cap Modifiers](#cap-modifiers)
  - [Drop Modifiers](#drop-modifiers)
  - [Reroll Modifiers](#reroll-modifiers)
  - [Replace Modifiers](#replace-modifiers)
  - [Unique Results](#unique-results)
  - [Keep Modifiers](#keep-modifiers)
  - [Exploding Dice](#exploding-dice)
  - [Compounding Exploding](#compounding-exploding-)
  - [Penetrating Exploding](#penetrating-exploding-p)
  - [Multiplier](#multiplier-)
  - [Count Successes](#count-successes-s)
  - [Integer Division](#integer-division-n)
  - [Modulo](#modulo-n)
  - [Count Failures](#count-failures-fn)
  - [Explode Once and Explode Limit](#explode-once-and-explode-limit-o-n)
  - [Subtract and Deduct Failures](#subtract-and-deduct-failures-sf-df)
  - [Margin Below](#margin-below-msn)
  - [Coins](#coins-dc)
  - [Pool Groups](#pool-groups-)
  - [Wild Die](#wild-die-w)
  - [Annotations/Labels](#annotationslabels-text)
  - [Repeat Operator](#repeat-operator-xn)
  - [Total Multiplier](#total-multiplier-)
  - [Combining Modifiers](#combining-modifiers)
- [Multiple Dice Groups](#multiple-dice-groups-in-a-single-roll)
- [Common Use Cases](#common-use-cases)
- [Performance Considerations](#performance-considerations)

---

## Overview

Dice notation is a compact way to represent dice rolls and their modifications. For example, `4d20+2` means "roll four twenty-sided dice, then add two".

RANDSUM extends standard dice notation with modifiers like dropping the lowest rolls, rerolling specific values, and ensuring unique results. This reference covers the common features; the [Notation Syntax Guide](https://randsum.dev/notation/randsum-dice-notation/) and the [specification](https://notation.randsum.dev/) cover the rest, including Fate, percentile, zero-bias and custom-faced dice, reroll once (`ro{..}`), explode sequences (`!s{..}`, `!i`, `!r`), keep middle (`KM`), margin of success (`ms{..}`) and sort (`sa`, `sd`).

The core `roll()` function accepts several argument types: a **number** (sides for a single die, e.g. `roll(20)` for 1d20), a **notation string** (e.g. `roll("4d6L")`), an **options object** (e.g. `roll({ sides: 6, quantity: 4, modifiers: { drop: { lowest: 1 } } })`), or **multiple arguments** combined into one total (e.g. `roll("1d6+3", "3d6")`).

## Basic Syntax

All RANDSUM notation is case-insensitive (`2d8` = `2D8`).

### Standard Rolls

```typescript
// Roll one d20
roll(20) // number argument
roll("1d20") // notation string
roll({
  sides: 20,
  quantity: 1
})

// Roll four d6
roll("4d6")
roll({
  sides: 6,
  quantity: 4
})
```

## Special Dice

### Geometric Die (`gN`)

Roll dN again while it shows N; the result is the sum of every roll. Safety cap at 1000 iterations.

```typescript
roll("g6")   // e.g. [6, 6, 2] → 14 (mean 4.2)
roll("3g6")  // Three independent geometric rolls
```

### Draw Die (`DDN`)

Sampling without replacement — like drawing from a deck. Uses Fisher-Yates shuffle.

```typescript
roll("DD6")   // Draw one unique value from [1..6]
roll("3DD6")  // Draw 3 unique values
roll("6DD6")  // Full permutation of [1,2,3,4,5,6]
roll("8DD6")  // Full permutation + 2 more (reshuffles after exhaustion)
```

## Modifiers

### Basic Arithmetic

```typescript
roll("4d6+2") // Add 2 to total
roll({
  sides: 6,
  quantity: 4,
  modifiers: { plus: 2 }
})

roll("4d6-1") // Subtract 1 from total
roll({
  sides: 6,
  quantity: 4,
  modifiers: { minus: 1 }
})

roll("1d8+4*2") // * before +: the roll plus 8
roll("(1d8+4)*2") // Parentheses group: (roll + 4) * 2
roll("2*1d6") // A number may come first
roll("1d20 + 5") // Spaces may surround an operator
```

Arithmetic follows the usual precedence: `*`, `//` and `%` before `+` and `-`, equal precedence left to right. A notation needs at least one die, `/` is an error (use `//`), and two operators can't be adjacent (`1d6+(-2)`, not `1d6+-2`).

### Cap Modifiers

Limit roll values to specific ranges:

```typescript
roll("4d20C{>18}") // Cap rolls over 18 to 18
roll({
  sides: 20,
  quantity: 4,
  modifiers: {
    cap: { greaterThan: 18 }
  }
})

roll("4d20C{<3}") // Cap rolls under 3 to 3
roll({
  sides: 20,
  quantity: 4,
  modifiers: {
    cap: { lessThan: 3 }
  }
})

roll("4d20C{<2,>19}") // Cap rolls under 2 to 2 and over 19 to 19
roll({
  sides: 20,
  quantity: 4,
  modifiers: {
    cap: {
      greaterThan: 19,
      lessThan: 2
    }
  }
})
```

### Drop Modifiers

Drop specific dice from the results:

```typescript
roll("4d6L") // Drop lowest
roll({
  sides: 6,
  quantity: 4,
  modifiers: { drop: { lowest: 1 } }
})

roll("4d6L2") // Drop 2 lowest
roll({
  sides: 6,
  quantity: 4,
  modifiers: { drop: { lowest: 2 } }
})

roll("4d6H") // Drop highest
roll({
  sides: 6,
  quantity: 4,
  modifiers: { drop: { highest: 1 } }
})

roll("4d6H2") // Drop 2 highest
roll({
  sides: 6,
  quantity: 4,
  modifiers: { drop: { highest: 2 } }
})

roll("4d6LH") // Drop both lowest and highest
roll({
  sides: 6,
  quantity: 4,
  modifiers: { drop: { lowest: 1, highest: 1 } }
})

// Drop by value
roll("4d20D{>17}") // Drop rolls over 17
roll({
  sides: 20,
  quantity: 4,
  modifiers: { drop: { greaterThan: 17 } }
})

roll("4d20D{<5}") // Drop rolls under 5
roll({
  sides: 20,
  quantity: 4,
  modifiers: { drop: { lessThan: 5 } }
})

roll("4d20D{8,12}") // Drop 8s and 12s
roll({
  sides: 20,
  quantity: 4,
  modifiers: { drop: { exact: [8, 12] } }
})
```

### Reroll Modifiers

Reroll dice matching certain conditions:

```typescript
roll("4d20R{>17}") // Reroll results over 17
roll({
  sides: 20,
  quantity: 4,
  modifiers: { reroll: { greaterThan: 17 } }
})

roll("4d20R{<5}") // Reroll results under 5
roll({
  sides: 20,
  quantity: 4,
  modifiers: { reroll: { lessThan: 5 } }
})

roll("4d20R{8,12}") // Reroll 8s and 12s
roll({
  sides: 20,
  quantity: 4,
  modifiers: { reroll: { exact: [8, 12] } }
})

roll("4d20R{<5}3") // Reroll under 5, rerolling at most 3 dice
roll({
  sides: 20,
  quantity: 4,
  modifiers: {
    reroll: {
      lessThan: 5,
      max: 3
    }
  }
})
```

### Replace Modifiers

Replace specific results with new values:

```typescript
roll("4d20V{8=12}") // Replace 8s with 12s
roll({
  sides: 20,
  quantity: 4,
  modifiers: {
    replace: {
      from: 8,
      to: 12
    }
  }
})

roll("4d20V{>17=20}") // Replace results over 17 with 20
roll({
  sides: 20,
  quantity: 4,
  modifiers: {
    replace: {
      from: { greaterThan: 17 },
      to: 20
    }
  }
})

roll("4d20V{<5=1}") // Replace results under 5 with 1
roll({
  sides: 20,
  quantity: 4,
  modifiers: {
    replace: {
      from: { lessThan: 5 },
      to: 1
    }
  }
})
```

### Unique Results

Force unique rolls within a pool:

```typescript
roll("4d20U") // All results must be unique
roll({
  sides: 20,
  quantity: 4,
  modifiers: { unique: true }
})

roll("4d20U{5,10}") // Unique except 5s and 10s can repeat
roll({
  sides: 20,
  quantity: 4,
  modifiers: {
    unique: { notUnique: [5, 10] }
  }
})
```

### Keep Modifiers

Keep specific dice from the result (complement to drop):

```typescript
roll("4d6K3") // Keep highest 3
roll({
  sides: 6,
  quantity: 4,
  modifiers: { keep: { highest: 3 } }
})

roll("4d6K") // Keep highest 1
roll({
  sides: 6,
  quantity: 4,
  modifiers: { keep: { highest: 1 } }
})

roll("4d6kl2") // Keep lowest 2
roll({
  sides: 6,
  quantity: 4,
  modifiers: { keep: { lowest: 2 } }
})

roll("4d6kl") // Keep lowest 1
roll({
  sides: 6,
  quantity: 4,
  modifiers: { keep: { lowest: 1 } }
})
```

**Note:** Keeping N highest is dropping the rest from the bottom: `4d6K3` is the same as `4d6L1`. The count is of the dice in the pool when the keep runs, so `4d6!K3` keeps 3 of the 4 or more dice the explosion left.

A roll group takes one keep and one drop by value (`D{...}`): `4d6K3K2` and `4d6D{1}D{2}` are errors, so write `4d6D{1,2}`. Keep highest and keep lowest can't be combined (`4d6K2kl`). Drops by position add up (`4d6LL` is `4d6L2`), and a keep adds to them.

### Exploding Dice

Roll additional dice on maximum results:

```typescript
roll("4d20!") // Roll an extra d20 for each 20 rolled
roll({
  sides: 20,
  quantity: 4,
  modifiers: { explode: true }
})
```

Plain explode takes no depth: `3d6!5` and `3d6!0` are rejected. Use compound (`!!N`) or penetrate (`!pN`) when you need a depth.

**How it works:** When a die shows its maximum value, it "explodes" - a new die is rolled and added to the result. This continues for each new maximum value rolled, creating additional dice in the result.

**Example:** `3d6!` rolls [6, 4, 6]. The two 6s explode, adding [5, 3]. Final result: [6, 4, 6, 5, 3] = 24.

### Compounding Exploding (!!)

Exploding dice that add to the triggering die instead of creating new dice:

```typescript
roll("3d6!!") // Compound explode: add to die instead of new dice
roll({
  sides: 6,
  quantity: 3,
  modifiers: { compound: true }
})

roll("3d6!!5") // Compound explode with max depth of 5
roll({
  sides: 6,
  quantity: 3,
  modifiers: { compound: 5 }
})

roll("3d6!!0") // Compound explode unlimited (capped at 1000)
roll({
  sides: 6,
  quantity: 3,
  modifiers: { compound: 0 }
})
```

**How it works:** When a die shows its maximum value, it compounds - a new roll is added **directly to that die's value**. Unlike regular exploding, this doesn't create new dice; it modifies the existing die.

**Example:** `1d6!!` rolls 6. This compounds, rolling 4. The die value becomes 6 + 4 = 10. If that 4 had been a 6, it would compound again: 6 + 6 + 3 = 15.

**Use cases:** Compounding is useful in systems where you want explosive growth on a single die value rather than multiple dice. Common in damage systems where a critical hit adds to the base damage value.

**Differences from Explode:**

- **Explode (`!`)**: Creates new dice → `[6, 4, 6]` becomes `[6, 4, 6, 5, 3]` (5 dice)
- **Compound (`!!`)**: Modifies existing die → `[6, 4, 6]` becomes `[15, 4, 12]` (still 3 dice)

### Penetrating Exploding (!p)

Exploding dice where each subsequent explosion subtracts 1 (Hackmaster-style):

```typescript
roll("3d6!p") // Penetrate explode: subtract 1 from subsequent rolls
roll({
  sides: 6,
  quantity: 3,
  modifiers: { penetrate: true }
})

roll("3d6!p5") // Penetrate with max depth of 5
roll({
  sides: 6,
  quantity: 3,
  modifiers: { penetrate: 5 }
})

roll("3d6!p0") // Penetrate unlimited (capped at 1000)
roll({
  sides: 6,
  quantity: 3,
  modifiers: { penetrate: 0 }
})
```

**How it works:** When a die shows its maximum value, it penetrates - a new roll is made, but 1 is subtracted from the result before adding. Each subsequent penetration also subtracts 1. This creates a diminishing return effect.

**Example:** `1d6!p` rolls 6. This penetrates, rolling 5. The value added is 5 - 1 = 4, so the die becomes 6 + 4 = 10. If that roll had been a 6, it would penetrate again: roll 3, subtract 1 = 2, so the die becomes 6 + 4 + 2 = 12.

**Use cases:** Penetrating dice are used in Hackmaster and similar systems where you want explosive results but with diminishing returns to prevent unlimited growth.

**Comparison:**

- **Explode (`!`)**: `[6]` → `[6, 6, 4]` = 16 (new dice added)
- **Compound (`!!`)**: `[6]` → `[16]` = 16 (die value modified)
- **Penetrate (`!p`)**: `[6]` → `[12]` = 12 (6 + (6-1) + (3-1) if it keeps penetrating, die value modified with -1 on each subsequent roll)

### Multiplier (\*)

Multiply the total where it is written:

```typescript
roll("2d6*2+3") // (dice sum * 2) + 3
roll({
  sides: 6,
  quantity: 2,
  modifiers: {
    multiply: 2,
    plus: 3
  }
})

roll("4d6*3") // Multiply dice sum by 3
roll({
  sides: 6,
  quantity: 4,
  modifiers: { multiply: 3 }
})
```

**How it works:** The multiplier is applied after every dice modifier (drop, keep, explode, etc.), and before any `+` or `-`: `2d6*2+3` doubles then adds 3, `2d6+3*2` adds 6.

**Example:** `2d6*2+3` rolls [4, 5] = 9. Multiplied by 2 = 18. Plus 3 = 21.

**Use cases:** Critical hits that double or triple base damage before modifiers. Or systems where dice are multiplied before bonuses are added.

### Total Multiplier (\*\*)

Multiply the total where it is written, like `*`; written last, it multiplies the final total:

```typescript
roll("2d6+3**2") // (dice + 3) * 2
roll({
  sides: 6,
  quantity: 2,
  modifiers: {
    plus: 3,
    multiplyTotal: 2
  }
})

roll("4d6L+2**3") // ((drop lowest) + 2) * 3
roll({
  sides: 6,
  quantity: 4,
  modifiers: {
    drop: { lowest: 1 },
    plus: 2,
    multiplyTotal: 3
  }
})
```

**How it works:** `**` multiplies everything written before it (inside parentheses or a pool group, everything before it there), and the roll continues from the product.

**Example:** `2d6+3**2` rolls [4, 5] = 9. Plus 3 = 12. Multiplied by 2 = 24.

**Use cases:** Final multipliers like area effect multipliers, critical hit total multipliers, or system-wide bonuses that apply to the entire result.

**Difference from `*`:** `*` binds tighter than `+`; `**` takes everything before it:

- `2d6+3*2` = 9 + 6 = 15
- `2d6+3**2` = (9 + 3) × 2 = 24
- `2d6*2+3**2` = ((9 × 2) + 3) × 2 = 42

### Count Successes (S{...})

Count dice meeting a threshold instead of summing values. Used in dice pool systems like World of Darkness and Shadowrun:

```typescript
roll("5d10S{7}") // Count how many dice rolled >= 7
roll({
  sides: 10,
  quantity: 5,
  modifiers: {
    count: { greaterThanOrEqual: 7 }
  }
})

// With botch threshold (successes - botches)
roll("5d10S{7,1}") // Count successes >= 7, subtract botches <= 1
roll({
  sides: 10,
  quantity: 5,
  modifiers: {
    count: {
      greaterThanOrEqual: 7,
      lessThanOrEqual: 1,
      deduct: true
    }
  }
})
```

**How it works:** Instead of summing dice values, the total becomes a count of dice that meet or exceed the threshold. If a botch threshold is specified, dice at or below that value are subtracted from the success count.

**Example:** `5d10S{7}` rolls [8, 3, 10, 6, 9]. Successes >= 7: [8, 10, 9] = 3.

**Example with botch:** `5d10S{7,1}` rolls [8, 1, 10, 1, 9]. Successes: 3, Botches: 2. Result = 1.

### Integer Division (//N)

Integer divide the total (truncates toward zero via `Math.trunc`):

```typescript
roll("4d6//2") // Integer divide total by 2
roll({
  sides: 6,
  quantity: 4,
  modifiers: { integerDivide: 2 }
})
```

### Modulo (%N)

Apply modulo to the total:

```typescript
roll("4d6%3") // Total modulo 3
roll({
  sides: 6,
  quantity: 4,
  modifiers: { modulo: 3 }
})
```

### Count Failures (F{N})

Count how many dice rolled at or below a threshold. Requires curly braces to avoid conflict with Fate dice:

```typescript
roll("5d10F{3}") // Count dice that rolled <= 3
roll({
  sides: 10,
  quantity: 5,
  modifiers: {
    count: { lessThanOrEqual: 3 }
  }
})
```

### Explode Once and Explode Limit (!o, !N)

```typescript
roll("6d10!o") // Each 10 adds one d10; the new dice never explode
roll("6d10!o{>8}") // Each 9 or 10 adds one d10
roll("6d10!2") // Explode on 10, chains included, at most 2 new dice
roll("6d10!5{=10}") // Same as Foundry's x5=10
```

### Subtract and Deduct Failures (sf{}, df{})

```typescript
roll("3d6sf{<3}") // Dice under 3 count as their negative: [1, 4, 6] = 9
roll("4d6df{=1}") // Each 1 counts as -1: [6, 6, 1, 3] = 14
roll("3d6sf") // sf alone: 1s are the failures (df alone too)
```

### Margin Below (ms{<N})

```typescript
roll("1d20ms{<15}") // 15 less the roll: a 10 gives 5
```

### Coins (dc)

```typescript
roll("4dc") // Four coins: tails 0, heads 1, total = heads
roll("3dcc1") // Count heads (c0 counts tails)
```

### Pool Groups ({...})

```typescript
roll("{4d6,3d8}K") // Keep the higher of two totals
roll("{1d20,1d20}kl+5") // Keep the lower, add 5
roll("{3d6,3d6,3d6}#{>=10}") // Count the totals of 10 or more
```

A pool group takes keep, drop by position and count after its closing brace, and nothing else; a member's own modifiers go inside: `{4d6L,3d8!}K`.

### Wild Die (W)

D6 System wild die (West End Games). Last die is "wild":

- Wild = max (6): compound explode (keep rolling and adding while max)
- Wild = 1: remove wild die AND highest non-wild die
- Otherwise: no change

```typescript
roll("5d6W") // Last die is wild
roll({
  sides: 6,
  quantity: 5,
  modifiers: { wildDie: true }
})
```

### Annotations/Labels ([text])

Attach metadata labels to dice terms — flavor text with no mechanical effect. A dice term takes at most one label, after its dice or any of its modifiers (`2d6[fire]+3` is `2d6+3[fire]`; `2d6[a][b]` is an error). A label can't contain a line break or other control character:

```typescript
roll("2d6+3[fire]+1d4[cold]") // Labels on roll groups
roll("4d6L[strength]")        // Label the roll purpose
```

### Repeat Operator (xN)

Repeat a roll expression N times (notation sugar):

```typescript
roll("4d6Lx6")  // Equivalent to six separate 4d6L rolls
roll("2d6+3x4") // Roll 2d6+3 four times
roll("4d6x2x3") // Repeats in a row multiply: six rolls of 4d6
```

A repeat comes last, after any label (`4d6L[str]x6`). An `xN` with a modifier or another die after it is Foundry's explode on N, not a repeat: `2d6x2+3` explodes on 2, then adds 3.

### Combining Modifiers

Modifiers can be chained together, and they run in the order you write them, with one rule on top: every modifier on the dice (cap, replace, reroll, explode, wild die, unique, drop, keep) runs before any modifier on the total (count, multiply, plus, minus, divide, modulo, sort). In an options object, the key order is the order.

These kinds of notation are rejected because they would not roll as written: any modifier after arithmetic (`4d6+2L`, `5d10+2S{7}`; write `4d6L+2`, `5d10S{7}+2`), a modifier written twice with another between (`4d6!L!`, `2d6+1*2+3`), a drop by condition after a drop by position (`4d6HD{>5}`; write `4d6D{>5}H`), a wild die after a drop or keep (`5d6LW`; write `5d6WL`), a keep or a drop by value written twice (`4d6K3K2`, `4d6D{1}D{2}`), and keep highest with keep lowest (`4d6K2kl`).

```typescript
roll("4d6L+2") // Drop lowest, add 2
roll("2d20!H+1") // Explode, then drop highest, add 1
roll("4d6R{<3}L") // Reroll under 3, then drop lowest
roll("3d6!!*2+3") // Compound explode, multiply by 2, add 3
roll("2d6*2+3**2") // Multiply dice by 2, add 3, multiply total by 2
roll("4d6!K3+2") // Explode, then keep highest 3, add 2
roll("3d6!pL+1") // Penetrate explode, drop lowest, add 1
roll("5d6W+2") // Wild die with modifier
roll("4d6Lx6") // Six ability score rolls
```

**Important Notes:**

- Arithmetic follows precedence: `2d6*2+3` = (sum × 2) + 3, and `2d6+3*2` = sum + 6
- You can use both multipliers together: `2d6*2+3**2` = ((sum × 2) + 3) × 2
- Write explode before drop to let an exploded die be dropped: `4d6!L` explodes first, then drops the lowest of everything rolled; `4d6L!` drops first, then explodes
- `4d6C{>4}L` caps every die before the lowest is dropped

## Multiple Dice Groups in a Single Roll

You can roll several dice groups in a single call by passing multiple arguments:

```typescript
roll("1d20", "-2d6", "10d8+2") // Roll 1d20, subtract 2d6, add 10d8 + 2
roll("1d20-2d6+10d8+2") // Same as above, but in a single string
```

## Adding or Subtracting Rolls from the Total

You can add or subtract rolls from the total by using the `arithmetic` option, or by adding a `+` or `-` to the notation:

```typescript
roll("2d12-1d6") // Roll 2d12, add them, then subtract 1d6
```

## Common Use Cases

### D&D 5e Critical Hits

- **Double base damage**: `2d6*2+3` → (9 × 2) + 3 = 21
- **Double total damage**: `2d6+3**2` → (9 + 3) × 2 = 24

### D&D 5e Ability Score Generation

```typescript
roll("4d6K3") // Roll 4d6, keep highest 3
roll("4d6L") // Equivalent: Roll 4d6, drop lowest 1
```

### D&D 5e Advantage/Disadvantage

```typescript
roll("2d20K") // Advantage: keep highest
roll("2d20kl") // Disadvantage: keep lowest
```

### Hackmaster Penetrating Dice

```typescript
roll("1d6!p") // Standard penetrate
roll("2d6!p+3") // Penetrate with modifier
```

### Area Effect Spells

```typescript
roll("8d6*2") // 8d6 damage, doubled for area effect
roll("8d6+5**2") // 8d6+5 damage, doubled for area effect
```

## Performance Considerations

### Depth Limits

All explosive modifiers (explode, compound, penetrate) have built-in depth limits:

- **Explicit depth**: `!!N`, `!pN` - Limited to N depth
- **Unlimited (0)**: `!!0`, `!p0` - Capped at 1000 for safety
- **Default**: `!`, `!!`, `!p` - Keep going while each new roll is a maximum, capped at 1000

### Best Practices

1. **Use depth limits** for explosive modifiers in production code
2. **Keep dice quantities reasonable** (< 100 dice for best performance)
3. **Prefer compound over explode** if you don't need separate dice tracking
4. **Use multipliers sparingly** - they're cheap but unnecessary if not needed

## Attribution

The extended notation syntax was inspired by [Sophie's Dice](https://sophiehoulden.com/dice/documentation/notation.html#keep).
