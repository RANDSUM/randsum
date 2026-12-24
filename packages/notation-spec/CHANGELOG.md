# @randsum/notation-spec

## 0.4.0

### Minor Changes

- [#1543](https://github.com/RANDSUM/randsum/pull/1543) [`afc38d7`](https://github.com/RANDSUM/randsum/commit/afc38d7f158e68d8254729a4f9b1d5d6a7f0a1a6) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RANDSUM moves to RDN 0.11.0: arithmetic follows the usual precedence, and the notation gains parentheses, pool groups, coins and five modifiers, so rolls written for Foundry VTT read as they do there.
  
  **Breaking: precedence.** `*`, `//` and `%` now bind tighter than `+` and `-`: `2d6+3*2` is the sum plus 6 (it was (sum + 3) × 2), and `1d6-7//2` is 1 - 3. Write `(2d6+3)*2` for the old meaning. `**` still multiplies everything before it, so `2d6+3**2` is unchanged. An operator may now repeat (`2d6*2*3`, `2d6+1*2+3`), and `notationToOptions` folds a die expression's arithmetic into one constant (`1d20+5-2` gives `{ plus: 3 }`). An options object's arithmetic keys still run in key order.
  
  **New notation.** Parentheses and a leading operand (`(1d8+4)*2`, `2*1d6`, `-(1d6+2)`, `1d6*1d4`); pool groups that keep, drop or count whole rolls (`{4d6,3d8}K`, `{1d20,1d20}kl+5`); coins (`4dc`, with the call `c`/`c0`/`c1`); Explode Once `!o`, Explode Limit `!N`, Subtract Failures `sf{...}`, Deduct Failures `df{...}` and Margin Below `ms{<N}`, with the options keys `explodeOnce`, `explodeLimit`, `subtractFailures`, `deductFailures` and `marginBelow`. Foundry's `xo`, `x5=10`, `sf`, `df` without `cs` and `ms<N` now read as those modifiers instead of being errors. Whitespace may surround an operator, a parenthesis, a brace or a comma (`1d20 + 5`). A divisor that evaluates to 0 (`1d6//(1d2-1)`) throws a `RollError`. When dice combine in a way their sum cannot say (parentheses, a pool group, a die times a die), `validateNotation` adds `expression`, the whole notation without whitespace, since its per-die `notation`, `description` and `options` leave that arithmetic out; the MCP `validate` tool adds it to the description. Notation written from an options object keeps its key-order meaning, with parentheses where needed (`{ plus: 3, multiply: 2 }` is `(1d6+3)*2`).
  
  **Spec.** RDN 0.11.0 states all of this, with vectors 137 to 180 and claim tests for every new claim; vectors 67, 70, 81, 100, 115 to 118 and 123 changed. 0.10.0 stays published. `rdn-conformance` runs the 0.11.0 vectors and claims.

- [#1543](https://github.com/RANDSUM/randsum/pull/1543) [`afc38d7`](https://github.com/RANDSUM/randsum/commit/afc38d7f158e68d8254729a4f9b1d5d6a7f0a1a6) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The conformance suite now checks every claim of the specification, not only the vectors. `claims/v0.10.0.json` lists each claim of RDN 0.10.0 (1,011 of them) with how it is checked: 826 by claim tests that any implementation can run through its adapter, 26 for the implementation to declare (such as how evenly it maps random values to faces) and 159 that describe the document. `rdn-conformance` runs the claim tests after the vectors and reports each claim; `--require-claims` makes a failing claim test fail the run, `--no-claims` skips them and `--claims <file>` reads another file. The vectors still decide the level, and an adapter written for earlier versions works unchanged: the new optional request fields `random` and `seedSides` and response field `draws` are described in the README.
  
  RDN 0.10.0 revision 4 states that a Fate or Zero-Bias die's vector values are the faces shown, as vectors 5, 34 and 90 already used, and adds Section 11.3.2 on claim tests. No vector changes.

## 0.3.2

### Patch Changes

- [#1539](https://github.com/RANDSUM/randsum/pull/1539) [`f0c4dfd`](https://github.com/RANDSUM/randsum/commit/f0c4dfd3355bb7fa430ff4deef71602ebafe246b) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The MIT licence names its copyright holder as "Alex Jarvis and the RANDSUM contributors", as the notation specification does. The licence terms are unchanged.

- [#1538](https://github.com/RANDSUM/randsum/pull/1538) [`b8f8d0c`](https://github.com/RANDSUM/randsum/commit/b8f8d0c872d9057f6ad13314b48c38a43b850597) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.10.0 revision 3 corrects one sentence of Section 6.9: it said Margin of Success may come between the repeats of Plus or Minus, which the rule that arithmetic comes last already rules out. It now says only Plus and Minus commute. No vector or roll changes.

## 0.3.1

### Patch Changes

- [#1534](https://github.com/RANDSUM/randsum/pull/1534) [`730f1d5`](https://github.com/RANDSUM/randsum/commit/730f1d5283a0a7b0e159dbe34fd2e8c923c2b212) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `rdn-conformance` no longer crashes without a report when an adapter closes its input partway through a run; it fails the remaining vectors instead.

- [#1537](https://github.com/RANDSUM/randsum/pull/1537) [`310d54e`](https://github.com/RANDSUM/randsum/commit/310d54ed475c66b0396952b9f4302fbcacb3bc65) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.10.0 revision 2: a standards review of the specification text. Security Considerations is now its own section (13), with Internationalization Considerations (12), a Copyright Notice and references split into normative and informative. Leftover wording from the old fixed priority order is corrected to written order, the grammar derives vector 112 (`5d10x10cs>=8`) and settles overlapping tokens by longest match, and `dF.1` is stated as required at Level 3. No existing vector's expected result changes.
  
  The revision also tightens what counts as valid notation, and the roller follows it. These used to roll and are now errors:
  
  - **Control characters in labels.** Annotation text (`[fire]`) and Custom Faces labels (`d{a,b}`) can no longer hold a control character (tab included), a line break (including U+2028 and U+2029) or a Unicode noncharacter. `2d6[a\nb]` and `d{a,\tb}` throw; spaces, accented letters, emoji and right-to-left text still work.
  - **Unicode spaces are not whitespace.** Only space, tab, carriage return and line feed are trimmed from the ends of a notation. A byte order mark or a no-break space (`'\uFEFF2d6'`, `'4d6L\u00A0'`) is now an error instead of being silently removed, and `suggestNotationFix` offers the cleaned-up notation.
  - **Ill-formed strings.** A notation string holding a lone UTF-16 surrogate is rejected.
  - **A bound on the whole roll.** One `roll()` call may ask for at most 1,000,000 dice across its arguments, pools and repeats (`10000d6x100` is the most), and `validateNotation` reports a notation over it as invalid. A roll whose explosions, rerolls or geometric dice would draw more than 1,000,000 random values throws a `RollError`.
  
  The vectors file gains error vectors 127 to 136 for these rules.
  
  The `rdn-conformance` runner now reads adapter responses line by line on line feeds only, so an adapter that writes U+2028 or U+2029 unescaped (which JSON allows) stays in step under Bun.

## 0.3.0

### Minor Changes

- [#1530](https://github.com/RANDSUM/randsum/pull/1530) [`b380779`](https://github.com/RANDSUM/randsum/commit/b38077956bd60dd434f99617f4f1332d53639f40) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Modifiers now run in the order you write them, the way Foundry VTT and most dice tools apply them, and RANDSUM reads Foundry's dice notation as written. The notation spec moves to RDN 0.10.0.
  
  **Breaking: written order.** `4d6L!` drops the lowest die and then explodes; `4d6!L` explodes and then drops. `2d6+3*2` is (sum + 3) × 2. Every modifier on the dice still runs before any modifier on the total, and arithmetic (`+`, `-`, `*`, `//`, `%`, `**`) must be written last, as Foundry requires: `4d6L+2` rolls, and `4d6+2L` is now an error. An options object's modifiers run in its key order, with the same rule: `{ drop: { lowest: 1 }, explode: true }` drops first. `**` now runs where it is written, like `*`. Notation that would not roll as written is now an error too: a modifier written twice with another between (`4d6!L!`, `2d6+1*2+3`), and a drop by condition after a drop by position (`4d6HD{>5}`; write `4d6D{>5}H`). A wild die written after a drop or keep (`5d6LW`; write `5d6WL`) is an error too, since the drop could remove it. A Keep followed by a Drop that would leave no dice, such as `2d20K1H`, now throws when rolled. An options object that lists a total modifier before `count`, such as `{ plus: 2, count: { greaterThan: 3 } }`, now throws a `ModifierError`, since the count would replace it: put `count` first. It also throws when a negative `plus` and a `minus` are not next to each other (`{ plus: -2, multiply: 2, minus: 1 }`), because notation could only write that as a split repeat: merge them into one `plus`, or keep them together. The `@randsum/ui` roller keys place each modifier where it rolls as written: a count before the total modifiers, a drop beside the drops already there; a key that would make the notation stop rolling does nothing. The `description` and `notation` of a roll list the modifiers in the order they run.
  
  **Foundry VTT spellings.** `kh` keeps the highest dice, so `2d20kh1` rolls advantage; it used to keep the lowest. Foundry's `d`, `dl`, `dh`, `r`, `rr`, `x`, `min`, `max`, `cs`, `cf`, `df`, `even`, `odd` and `ms` read as the RANDSUM modifiers that do the same thing, and a roll's notation shows the RANDSUM form. Foundry modifiers RANDSUM has no equivalent for (`xo`, `x5=10`, `sf`) are an error. A trailing `xN` is still the repeat operator; an `xN` with more notation after it is Foundry's explode on N. A brace-less `R` is Foundry's reroll once (`4d6R<3`); RANDSUM's recursive reroll still takes braces (`4d6R{<3}`).
  
  **Spec.** RDN 0.10.0 states written order (Section 6.3) and the Foundry spellings (Section 8.9), with vectors 108 to 126; 0.9.0 stays published. `rdn-conformance` runs the 0.10.0 vectors.

## 0.2.0

### Minor Changes

- [#1516](https://github.com/RANDSUM/randsum/pull/1516) [`eec4683`](https://github.com/RANDSUM/randsum/commit/eec4683318ab8cb092b7ba1bb1783ea7b803b173) Thanks [@alxjrvs](https://github.com/alxjrvs)! - `require()` works, from Node 20.19 and in bundlers. The packages are still ESM only; their exports no longer hide behind the `import` condition.

## 0.1.1

### Patch Changes

- [#1391](https://github.com/RANDSUM/randsum/pull/1391) [`66edbb8`](https://github.com/RANDSUM/randsum/commit/66edbb8c47bfc1205e5fa53317fceb4f44c8a96d) Thanks [@alxjrvs](https://github.com/alxjrvs)! - Roller, games and MCP fixes from the core audit.
  
  - **Unique exemptions repeat.** `U{...}` lets the listed values repeat (spec 6.5.3), so `3d2U{1}` and `7d6U{1}` now roll instead of throwing. A pool is rejected only when it has fewer distinct faces than dice and no exempt value is one of its faces: `7d6U` and `7d6U{7}` still throw. Custom faces count distinct values, so `3d{1,1,2}U` is rejected up front instead of failing after 99 rerolls.
  - **Modifier errors read once.** A modifier's error was wrapped twice ("Modifier error for "unique": Modifier error for "unique": ...") and lost its context. It now propagates as thrown, and a non-RANDSUM error (a bug) is no longer reported as a `ModifierError`.
  - **`validateNotation` means it rolls.** Notation that parses but cannot roll (`2d6L3`, `3d2U`, `1d6R{7}`, `99999d6`) was reported valid. It is now invalid with the reason `roll()` would give, and the invalid result has a new optional `error.code` (`INVALID_NOTATION`, or for example `MODIFIER_ERROR`). The MCP `validate` tool inherits this, and `@randsum/ui`'s field shows the modifier's reason.
  - **Geometric dice.** Their description said they roll until a 1 and count the rolls, and left out the quantity; it now reads `Roll 3g6 (geometric: roll again on each 6, summing all rolls)`. A geometric die now takes only total modifiers (`+`, `-`, `*`, `//`, `%`, `**`): `g6L` or `3g6#{>6}` throws "Pool modifiers are not supported on geometric dice", because a geometric pool holds every roll, not one value per die. Spec 0.9.0 rev. 5 states the rule (Section 4.3) and adds error vectors 60 and 61. It also corrects Section 4.6: Custom Faces dice may take a quantity.
  - **Error class names** survive minification: `constructor.name` is `ModifierError`, `SchemaError` and so on, not a single letter.
  - **Game inputs.** Generated `roll()` functions checked an integer input only when it was already a number, so an untyped caller's `pbta({ stat: '3' })` rolled a total of 9300 and `pbta({})` rolled `2d6+NaN`. A required integer is now always checked, and an optional one whenever it is given. A bare value where an input object is expected (root-rpg `roll(2)`) throws `SchemaError` instead of silently using defaults.
  - **Codegen.** `generateCode` rejects the `markDice`/`keepMarked` modify ops, which it never implemented, instead of generating a roll without the filter. Refreshing remote tables now applies `dataPath`.
  - **MCP.** The `roll` tool reports invalid notation with the `INVALID_NOTATION` code.

- [#1373](https://github.com/RANDSUM/randsum/pull/1373) [`d6c00e9`](https://github.com/RANDSUM/randsum/commit/d6c00e9304ff6b16248647721dc88bc1396f7d05) Thanks [@alxjrvs](https://github.com/alxjrvs)! - The spec's home is https://notation.randsum.dev/. The runner's badge Markdown, the vectors' `$id` and `$schema`, and the package homepage point there, and the MCP tool descriptions link the spec at its new address. The old randsum.dev URLs redirect.

- [#1435](https://github.com/RANDSUM/randsum/pull/1435) [`dee0718`](https://github.com/RANDSUM/randsum/commit/dee0718c6bf5b249c8ccd9db51833c041a6c9700) Thanks [@alxjrvs](https://github.com/alxjrvs)! - README: point to the standalone `rdn-conformance` binaries on each RANDSUM/notation-spec release, for running the vectors without Node.js.

- [#1430](https://github.com/RANDSUM/randsum/pull/1430) [`aeaeb4d`](https://github.com/RANDSUM/randsum/commit/aeaeb4d5365a5a154764f8bc0f3cb04723a9e91f) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.9.0 revision 6, and the roller brought into line with it.
  
  An audit of the notation spec against its grammar, vectors and the roller found places where the roller dropped part of a notation without a word, or disagreed with the text. The roller now does what the spec says:
  
  - **Drop keeps pool order.** `4d6L` on [6, 1, 3, 2] gives [6, 3, 2], as `4d6K3` always did; it used to sort the survivors. Among equal values the earliest die is removed, for `L`, `H`, `K` and `kl` alike.
  - **Rejected instead of half-read:** a count on Reroll Once (`4d6ro{1}2`), a zero Reroll count (`4d6R{1}0`), Keep highest with Keep lowest (`4d6K2kl`), zero or zero-padded sides on special dice (`z0`, `g0`, `DD0`, `z06`), junk in `U{...}` and `!s{...}` (`4d6U{a}`, `4d6!s{4,}`), `KM0`, `K03`, and an operand too large to hold exactly.
  - **Accepted, as the grammar reads:** `4d6!!!` (Compound then Explode), `4d6!sa` (Explode then Sort), a Count modifier in each pool (`2d6S{3}+2d6S{3}`), and reroll low or high (`4d6R{<2,>5}`), which used to throw "Impossible comparison".
  - **Condition lists are alternatives.** An operator written twice keeps the wider bound (`D{>2,>4}` drops everything above 2) instead of the last one written.
  - **Reroll's limit counts dice rerolled**, so `max: 1` with `once` rerolls one die. Its description reads "(up to 2 dice)".
  - **Unique** examines its last allowed reroll before giving up.
  - **Repeats** are limited by their product: `1d6x1000x1000` is rejected.
  - Options with Explode beside Compound, Penetrate or a sequence render notation that reads back (`4d6!!!p!`); they used to throw "Generated notation is invalid".
  
  `@randsum/notation-spec` gains vectors 62 to 105 (several pools, whitespace, conditional Drop and Explode, counts and depths, Wild Die, Inflation and Reduction, negative totals, modifier order against notation order). A response answers several pools as one pool in notation order. The runner now fails an `error` that arrives with a result or with an empty message, and a total on string faces.

- [#1432](https://github.com/RANDSUM/randsum/pull/1432) [`03f4193`](https://github.com/RANDSUM/randsum/commit/03f4193fb78c5655b892847eb9c93d119cf6eff5) Thanks [@alxjrvs](https://github.com/alxjrvs)! - RDN 0.9.0 revision 7, closing what the revision 6 audit left open.
  
  - `validateNotation().notation` keeps the die and the annotation it was given: `z6` is echoed as `1z6`, `d{a,b}` as `1d{a,b}`, `2d6+3[fire]` with its label. It used to hand back `1d6`, which rolls a different die.
  - A roll whose pool value or total passes `Number.MAX_SAFE_INTEGER` throws `RollError` in place of returning a rounded or infinite number.
  - Count's deduct mode rejects every pair of conditions that would make one value both a success and a failure, such as `#{>=3,<8}`, not only `>=` with `<=`.
  - Cap describes `C{>=5}` as "No Rolls greater than 5", which is what it does.
  - The conformance vectors cover the repeat operator: a vector's `expectedResults` and an adapter's `results` hold the pool and total of each evaluation (vectors 106 and 107).

Package releases are added above this line. Specification revisions are listed in Section 1.5 of the spec and below.

## Specification revisions

- **0.9.0 rev. 7** (2026-11-22): the items the rev. 6 audit left open. A repeated notation has vectors: `expectedResults` on a vector and `results` from an adapter hold each evaluation's pool and total (11.3), with vectors 106 and 107. Count's deduct mode rejects any pair of conditions that makes a value both a success and a failure (6.6.2). A pool value or total that is not an exact integer MUST be an error (9.4). A canonical form MUST re-parse to the same roll (11.5).
- **0.9.0 rev. 6** (2026-11-20): audit of the text, grammar, vectors and reference implementation. Stated for the first time: the order of authority among prose, grammar, vectors and reference implementation (1.3); pool order after Drop and Keep, the tie rule and die-by-die rolling (6.5.1); the Reroll limit (6.5.2); Unique's order (6.5.3); Keep highest with Keep lowest is an error (6.9); the committed choice among `!` forms (8.3); whitespace (8.2); repeat products and exact operands (9.4). Corrected: repeated operators in a condition list (5.2), the Replace, Reroll and Reroll Once grammar (Appendix F), the Scale list for geometric dice (4.3), Section 11.4. Vectors 62 to 105; a vector answers several pools as one pool in notation order (11.3). The runner fails an error that arrives with a result, an empty error message, and a total on string faces.
- **0.9.0 rev. 5** (2026-11-01): a geometric die takes only Scale modifiers, and any other modifier MUST be rejected (4.3); error vectors 60 and 61. Custom Faces dice MAY take a quantity (4.6 now agrees with 4.2 and vector 31).
- **0.9.0 rev. 4** (2026-10-31): the specification is published at https://notation.randsum.dev/; badge URLs, the vectors' location and `$id`, and the schema move with it. No normative change.
- **0.9.0 rev. 3** (2026-10-31): the specification, vectors and a conformance runner move to their own repository and package, under CC BY 4.0 (text) and MIT (vectors and runner). Vectors 31, 33 and 51 gain an `unseeded` field; the vectors file gains a JSON Schema; the runner and its adapter protocol are described in Section 11.3.1. No vector changes its expected result.
- **0.9.0 rev. 2** (2026-10-31): audit against the reference implementation; conformance badges; vectors 56 to 59.
- **0.9.0** (2026-03-21): initial public draft.
