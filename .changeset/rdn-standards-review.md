---
'@randsum/notation-spec': patch
'@randsum/roller': patch
'@randsum/games': patch
'@randsum/mcp': patch
---

RDN 0.10.0 revision 2: a standards review of the specification text. Security Considerations is now its own section (13), with Internationalization Considerations (12), a Copyright Notice and references split into normative and informative. Leftover wording from the old fixed priority order is corrected to written order, the grammar derives vector 112 (`5d10x10cs>=8`) and settles overlapping tokens by longest match, and `dF.1` is stated as required at Level 3. No existing vector's expected result changes.

The revision also tightens what counts as valid notation, and the roller follows it. These used to roll and are now errors:

- **Control characters in labels.** Annotation text (`[fire]`) and Custom Faces labels (`d{a,b}`) can no longer hold a control character (tab included), a line break (including U+2028 and U+2029) or a Unicode noncharacter. `2d6[a\nb]` and `d{a,\tb}` throw; spaces, accented letters, emoji and right-to-left text still work.
- **Unicode spaces are not whitespace.** Only space, tab, carriage return and line feed are trimmed from the ends of a notation. A byte order mark or a no-break space (`'\uFEFF2d6'`, `'4d6L\u00A0'`) is now an error instead of being silently removed, and `suggestNotationFix` offers the cleaned-up notation.
- **Ill-formed strings.** A notation string holding a lone UTF-16 surrogate is rejected.
- **A bound on the whole roll.** One `roll()` call may ask for at most 1,000,000 dice across its arguments, pools and repeats (`10000d6x100` is the most), and `validateNotation` reports a notation over it as invalid. A roll whose explosions, rerolls or geometric dice would draw more than 1,000,000 random values throws a `RollError`.

The vectors file gains error vectors 127 to 136 for these rules.

The `rdn-conformance` runner now reads adapter responses line by line on line feeds only, so an adapter that writes U+2028 or U+2029 unescaped (which JSON allows) stays in step under Bun.
