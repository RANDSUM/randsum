// The two helpers every element needs and nothing else: registering a tag and
// clearing a server-rendered shadow root. Kept apart from element.ts (which
// pulls in the roller's stylesheet) so an element that needs only these, such
// as the Rolls by RANDSUM stamp, bundles nothing else. Not a public entry.

/** Registers a tag once, and not at all where there is no DOM (server rendering). */
export function define(tag: string, element: CustomElementConstructor): void {
  if (typeof customElements === 'undefined' || customElements.get(tag) !== undefined) return
  customElements.define(tag, element)
}

/**
 * A server-rendered element arrives with a declarative shadow root already
 * painted. The first client render replaces it in place, so the page shows
 * the roller from the first frame and swaps to the live one with no flash.
 */
export function freshShadowRoot(host: HTMLElement): void {
  host.shadowRoot?.replaceChildren()
}
