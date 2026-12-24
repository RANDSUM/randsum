# RANDSUM Dice Notation

The specification of the RANDSUM Dice Notation (RDN), a format for dice rolls in tabletop games (`4d6L`, `1d20+5`, `3d6!{>5}`), with its conformance test vectors, a claim test for every checkable claim of the text, and a runner that proves which conformance level an implementation reaches.

- **Read it:** https://notation.randsum.dev/
- **Version:** 0.11.0 (draft community specification)
- **Vectors:** [`vectors/v0.11.0.json`](vectors/v0.11.0.json), described by [`schema/conformance.schema.json`](schema/conformance.schema.json)
- **Claims and claim tests:** [`claims/v0.11.0.json`](claims/v0.11.0.json), described by [`schema/claims.schema.json`](schema/claims.schema.json)
- **Badges:** https://notation.randsum.dev/conformance/

| Path | What it is | Licence |
| --- | --- | --- |
| `spec/` | The specification, one Markdown file per version | [CC BY 4.0](spec/LICENSE.md) |
| `vectors/` | Conformance test vectors, one JSON file per version | [MIT](LICENSE) |
| `claims/` | Every claim of the specification, and the claim tests that check them, one JSON file per version | [MIT](LICENSE) |
| `schema/` | JSON Schema for the vectors files | [MIT](LICENSE) |
| `src/`, `examples/` | The `rdn-conformance` runner and example adapters | [MIT](LICENSE) |

## Prove your roller conforms

Conformance comes in four levels, each a superset of the one before (spec Section 10): **1 Core**, **2 VTT Baseline**, **3 Extended** and **4 Full**. A level is reached when every vector it requires passes, together with every error vector.

1. Write an adapter: a small program, in your roller's language, that answers the runner over stdin and stdout ([protocol below](#adapter-protocol)). Start from [`examples/skeleton/adapter.py`](examples/skeleton/adapter.py), or read the reference adapter for `@randsum/roller` in [`examples/randsum-roller/`](examples/randsum-roller/).
2. Run the vectors against it (Node.js 18 or later):

   ```sh
   npx @randsum/notation-spec --level 2 -- python3 adapter.py
   ```

3. The runner prints each level's result, the failing vectors and why, and the badge for the highest level reached:

   ```
   RDN 0.11.0 conformance: 180/180 vectors pass

     Level 1 (Core)           pass   51 vectors
     Level 2 (VTT Baseline)   pass   72 vectors
     Level 3 (Extended)       pass  104 vectors
     Level 4 (Full)           pass  136 vectors

   RDN 0.11.0 Level 4 (Full) conformant.

   Badge:
     [![RDN 0.11.0 Level 4: Full](https://notation.randsum.dev/badges/v0.11.0/level-4.svg)](https://notation.randsum.dev/#10-conformance-levels)
   ```

   No Node.js? Each [release](https://github.com/RANDSUM/notation-spec/releases) carries a standalone `rdn-conformance` binary for Linux and macOS (x64 and arm64) and Windows (x64), with the vectors built in:

   ```sh
   ./rdn-conformance-linux-x64 --level 2 -- python3 adapter.py
   ```

   It exits 0 when the `--level` you asked for (default 1) is reached, so it can gate CI.

| Option | Meaning |
| --- | --- |
| `--level <1-4>` | Exit non-zero unless this level is reached (default 1) |
| `--vectors <file>` | A vectors file other than the bundled latest |
| `--claims <file>` | A claims file other than the bundled latest |
| `--no-claims` | Run the vectors alone |
| `--require-claims` | Also exit non-zero unless every claim test passes |
| `--json` | Print the full report as JSON |
| `--timeout <ms>` | How long to wait for each answer (default 5000) |

You don't have to use the runner: the vectors file stands alone, and spec Section 11.3 says how to use it with your own test framework.

## Adapter protocol

The runner starts the adapter command once and talks to it in [JSON Lines](https://jsonlines.org/): one request per line on the adapter's stdin, one response per line on its stdout, in order. Anything the adapter writes to stderr is shown, not parsed. Escape U+2028 and U+2029 as `\u2028` and `\u2029` in what you write: JSON allows them raw, but some line readers end a line at them.

**Request:** the vector's `id` and `notation`, and the die values to replay in place of the random number generator. They are consumed in this order: `seedRolls` (the initial pool), then `rerollRolls`, `explodeRolls`, `compoundRolls`, `penetrateRolls`, and last `sequenceRolls`, each of which is the value on its own explode-sequence die. Only the fields a vector uses are present. A value is the face as shown on the die: `-1` for a Fate minus, `0` on a zero-bias die. On a custom faces die it is the 1-based position of the face in the list. When the notation has several pools (`2d6+1d8`), `seedRolls` feeds them in notation order.

```json
{"id":56,"notation":"3d6!","seedRolls":[6,4,6],"explodeRolls":[6,2,3]}
```

**Response:** one of

```json
{"id":56,"pool":[6,4,6,6,2,3],"total":27}
{"id":28,"error":"Invalid notation: 4d"}
{"id":33,"pool":[2,5,3],"total":10,"seeded":false}
```

- `pool` is the final dice pool after every modifier, in the order the spec defines, and for several pools it is the pools one after another in notation order; `total` is the final result, or `null` when there is none (custom string faces).
- for a repeated notation (`4d6Lx2`), answer `results` instead: one `{"pool": [...], "total": n}` for each evaluation, in order, as in `{"id":106,"results":[{"pool":[6,3,2],"total":11},{"pool":[4,4,5],"total":13}]}`. The request's `seedRolls` feed the evaluations one after another
- `error` (a message, with no `pool`, `total` or `results` beside it) means the implementation rejected the notation. It passes an error vector and fails every other.
- `seeded: false` says the result was rolled without replaying the request's rolls. Custom faces and draw dice depend on how an implementation maps random numbers to faces and shuffles, so for vectors 31, 33 and 51 such a result is checked against the vector's `unseeded` field instead: the right number of dice, every value one of its faces, distinct where it says so, and a total that is the pool's sum, or `null` where the vector has none. On any other vector `seeded: false` relaxes nothing.
- `id` is optional; when present it must match the request.

### Protocol additions for claim tests

Claim tests (below) use the same requests and responses, with three optional additions. An adapter that knows none of them still passes most claim tests.

- `"random": true` on a request: roll with your own random number generator and replay nothing. Accept tests use it.
- `"seedSides"` on a request: the die size of each `seedRolls` value, where the notation's dice differ in size (`1d20+2d6`, explode sequences, Inflation, Reduction); `0` means the size of the notation's first die. Ignore it if your adapter can tell the sizes itself.
- `"draws"` on a response: how many values your implementation drew from its random source, on a result or an error. Claim tests about limits (99 rerolls, 1000 explosions) and about rejecting before rolling check it; without it they are skipped, not failed.

In a claim test's `seedRolls`, the values are one queue in the order the dice are drawn: the initial dice, then each die a modifier rolls, as for a vector's roll fields joined in order.

## Claim tests

The vectors decide your level. The claim tests go further: [`claims/v0.11.0.json`](claims/v0.11.0.json) lists every claim the specification makes (each sentence, table row, example line and grammar rule of its normative text, with an id such as `6.5.2#4`), and says how each is checked:

- `test`: one or more claim tests cite it.
- `declaration`: only the implementation can state it, such as how evenly it maps random values to faces, or what an API beyond notation does. Its `reason` says what to state.
- `document`: it describes the document, its files or its references.

Each test cites the claims it checks and is one of four kinds:

| `kind` | Passes when |
| --- | --- |
| `roll` | Replaying `rolls` gives each of `expectPool`, `expectTotal`, `expectResults`, `expectPoolSize`, `expectFaces`, `expectDistinct` and `expectDraws` that the test has |
| `reject` | The notation is rejected, with `rolls` replayed first where the error is found while rolling |
| `accept` | Rolled at random, the notation gives a result that meets each expectation the test has |
| `same` | Every notation in `notations`, on the same `rolls`, gives the same answer, or all are rejected |

A roll value is the face shown; on a Custom Faces die (`d{...}`) it is the face's 1-based position in the list, and an entry may be a `[value, sides]` pair where the notation's dice differ in size. The runner prints each claim as passing, failing, skipped, for the implementation to declare, or about the document. To run the tests in your own test framework instead, read the file and apply the same rules; tests have ids from 10001, so they never share an id with a vector.

The runner also has a library API for implementations in JavaScript, which skips the process:

```ts
import { formatReport, runConformance } from '@randsum/notation-spec'
import vectors from '@randsum/notation-spec/vectors/v0.11.0.json' with { type: 'json' }

const report = await runConformance(vectors, request => myAdapter(request))
console.log(formatReport(report))
```

## Claiming a level

Once a level passes, say so in the form "RDN 0.11.0 Level N (Name) conformant" and show that level's badge, linked to the spec. Every badge, with Markdown and HTML to paste, is at https://notation.randsum.dev/conformance/.

## Versions and changes

The specification follows semantic versioning. While it is a draft, a revision corrects a version in place; a conformance claim names the version, not the revision, and is made against the current one. Each revision is tagged here as `v<version>-rev.<n>` (for example `v0.9.0-rev.7`) and listed in the spec's Section 1.5 and in [`CHANGELOG.md`](CHANGELOG.md).

## Feedback and contributing

Open an issue or a discussion here for questions, proposals and reports from other implementations. The specification is developed in the [RANDSUM monorepo](https://github.com/RANDSUM/randsum/tree/main/packages/notation-spec) beside its reference implementation, `@randsum/roller`, and this repository is a mirror of that directory, updated on every change. Pull requests are welcome here and are carried over to the monorepo.

## Licence

The specification text in `spec/` is licensed under [CC BY 4.0](spec/LICENSE.md). The test vectors, schema, runner and examples are licensed under the [MIT licence](LICENSE).
