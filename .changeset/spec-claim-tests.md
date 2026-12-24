---
'@randsum/notation-spec': minor
---

The conformance suite now checks every claim of the specification, not only the vectors. `claims/v0.10.0.json` lists each claim of RDN 0.10.0 (1,011 of them) with how it is checked: 826 by claim tests that any implementation can run through its adapter, 26 for the implementation to declare (such as how evenly it maps random values to faces) and 159 that describe the document. `rdn-conformance` runs the claim tests after the vectors and reports each claim; `--require-claims` makes a failing claim test fail the run, `--no-claims` skips them and `--claims <file>` reads another file. The vectors still decide the level, and an adapter written for earlier versions works unchanged: the new optional request fields `random` and `seedSides` and response field `draws` are described in the README.

RDN 0.10.0 revision 4 states that a Fate or Zero-Bias die's vector values are the faces shown, as vectors 5, 34 and 90 already used, and adds Section 11.3.2 on claim tests. No vector changes.
