---
'@randsum/ui': minor
---

Every component is a Lit element first, with a wrapper for each framework:

- New `<randsum-game-card>` (`@randsum/ui/game-card`, plus `react/game-card` and `vue/game-card`) shows any `@randsum/games` result: the total, the game's headline and effects, and every step of the dice.
- New Astro components for every element at `@randsum/ui/astro/<element>`. They render on the server and upgrade in the browser.
- New React and Vue `Scope` wrappers.
- `@randsum/ui/ssr` adds `renderElement(tag, properties)` and `elementMarkup`.
- A table roller's `rows` and `columns`, a game card's `roll` and the roll steps' `records` can be set as JSON attributes.
- Accessibility: result and step groups no longer create landmarks, so a page can hold many rollers. The table roller's row list is labelled.
