/**
 * Character rules of RDN Section 8: what counts as whitespace, and which code
 * points annotation and face text may hold. Safe for the tokenize path.
 */

/**
 * How many RDN whitespace characters (space, tab, CR, LF: Section 8.2) `text`
 * starts with. `String.prototype.trim()` also strips U+00A0, U+FEFF and the other
 * Unicode spaces, which RDN rejects, so notation is never trimmed with it.
 */
export function leadingWhitespace(text: string): number {
  return text.length - text.replace(/^[ \t\r\n]+/, '').length
}

/** `text` without the RDN whitespace (Section 8.2) at either end. */
export function trimWhitespace(text: string): string {
  const start = leadingWhitespace(text)
  // Reversed, so the trailing run is a leading one: `[ \t\r\n]+$` backtracks.
  const end = text.length - leadingWhitespace([...text.slice(start)].reverse().join(''))
  return text.slice(start, end)
}

/**
 * The offset of the first lone surrogate in `text`, or -1: the string form of
 * ill-formed input, which RDN rejects rather than repairs (Section 8).
 */
export function loneSurrogateAt(text: string): number {
  return text.search(/\p{Cs}/u)
}

/**
 * The offset of the first code point annotation or face text may not hold, or
 * -1 (Section 8): the Unicode Assignables of RFC 9839 less tab, CR, LF, U+2028
 * and U+2029. That leaves out every control (`Cc`: C0, DEL, C1), line break,
 * surrogate and noncharacter.
 */
export function disallowedInText(text: string): number {
  return text.search(/[\p{Cc}\u2028\u2029\p{Cs}\p{Noncharacter_Code_Point}]/u)
}
