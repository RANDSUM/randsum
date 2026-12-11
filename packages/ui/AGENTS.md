# @randsum/ui

The RANDSUM roller as Web Components (custom elements) built with Lit, over
`@randsum/roller`, with thin React, Vue and Astro wrappers and React Native
components. The site's app, landing
page and modifier docs render them through the React and Astro wrappers.

Lit first, always: every UI component is a Lit element before anything else,
and each framework gets a thin wrapper over that element (React and Vue in
`src/react/` and `src/vue/`, Astro in `astro/`, Svelte through the types in
`src/svelte.ts`). Never build a component in a framework alone.
`__tests__/entries.test.ts` fails when an element lacks its React, Vue or Astro
wrapper. React Native has no DOM, so `src/native/` rebuilds each part from
native views on the same state.

## The kit underneath

`@randsum/ui` is an extension of `@srdtown/ui`, the shared UI of the
JRVS.works sites: the kit owns layout, controls, the footer and the JRVS.works
stamp; this package adds the dice (the roller, its parts, the game card, the
table roller and the Rolls by RANDSUM stamp). `@srdtown/ui` is an optional
peer, never a dependency, so a page without the kit never installs it; the
kit never imports this package. Two things tie them together:

- Theme: `src/tokens.css` falls back from each `--rsui-*` token to the
  matching `--st-*` role (`--st-brand`, `--st-ink`, …), so a page themed for
  the kit themes the roller with no mapping of its own. An explicit
  `--rsui-*` still wins.
- Server rendering: `src/ssr.ts` imports `@srdtown/ui/ssr`, so one
  `renderToString` call renders markup that mixes `st-*` and `randsum-*`
  tags (an `st-footer` carrying `randsum-rolls-by`). So `@randsum/ui/ssr`
  needs `@srdtown/ui` installed, as it needs `@lit-labs/ssr`.

Put a dice element in the kit's elements, never a copy of one: layout,
buttons and the footer come from `@srdtown/ui`.

## Layout

- Every `.ts` file directly in `src/`, `src/native/`, `src/react/` and `src/vue/` is
  a public entry with its own subpath, one per element, component, wrapper or
  helper (lodash style).
  There is no root barrel, so a page that imports `@randsum/ui/roller` never
  bundles the Vue wrappers, and one that imports `@randsum/ui/key-pad` gets
  only the key pad. `__tests__/entries.test.ts` holds `package.json`
  `exports`, the bunup `entry` list and the `size-limit` block to exactly that
  set: add a file and it must appear in all three.
- `src/roller-state.ts`: `RollerState`, the framework-free state (notation,
  check, tokens, last result, `edit`/`set`/`roll`/`press`/`choose`,
  `subscribe`). Every element and wrapper renders from one. `set` is a host
  setting the value (no event); `edit` is a user edit (fires `change`).
- `src/roller.ts`: `<randsum-roller>`, one element with `size` (`mini`,
  `compact`, `max`). It owns a `RollerState`, fires `randsum-change` and
  `randsum-roll` (composed, bubbling), and has a `roll()` method. Its
  `notation` accessor sets the state at once, so `roll()` straight after
  rolls the new value.
- Parts (`notation-field`, `roll-button`, `status-line`, `key-pad`,
  `preset-list`, `readout`, `roll-steps`): each element extends
  `PartElement` (`src/internal/element.ts`) and renders from its `roller`
  property, or else from the nearest `<randsum-scope>` (`src/scope.ts`, light
  DOM, no rendering).
- `src/internal/parts/`: one Lit template function per part. The roller
  composes them inside its own shadow root and each part element renders one,
  so there is one shadow root per element and ids (`aria-describedby`) work.
- `src/react/`: `Roller`, `useRoller` and each part. `src/internal/react.ts`
  sets properties in a layout effect and adds event listeners, so React 18
  (attributes only) and 19 behave the same. The `notation` prop is set only
  when it changes, so an unrelated render does not undo typing.
- `src/vue/`: the same set; properties go through Vue's `.prop` prefix
  (`src/internal/vue.ts`). `Roller` supports `v-model`.
- `src/native/`: React Native components, not wrappers: `Roller` (the same
  three sizes) and each part, built from `View`, `Text`, `TextInput` and
  `Pressable` on a `RollerState`. `react-native` is an optional peer and never
  reaches the web entries. Styles are a `StyleSheet` per theme
  (`src/internal/native/styles.ts`); `native/theme` holds the light and dark
  tokens (the `--rsui-*` set as an object) and `RollerThemeProvider`. Each part
  calls `useWatch`, so it re-renders on its own state's changes. The copy and
  the visible roll steps are shared with the elements through
  `src/internal/copy.ts` and `src/internal/steps.ts`. Max history lives in
  memory: `initialHistory` in, `onHistoryChange` out, for the app to persist.
  `__tests__/native.test.tsx` swaps `react-native` for DOM stand-ins.
- `src/svelte.ts`: types only. Svelte 5 sets properties and listens for
  events itself, and htmx and plain HTML need nothing.
- `astro/`: one Astro component per element, shipped as source (`.astro` files
  are compiled by the app). Each renders its element with `renderElement`
  from `dist/ssr.js` and loads `dist/<element>.js` in a `<script>`. Data
  properties (`keys`, `presets`, `rows`, `columns`, `roll`, `records`) are
  JSON attributes, so they survive server rendering.
- `src/ssr.ts`: `renderToString(markup)` (and `renderElement(tag, properties)`,
  which writes properties as attributes first) renders any markup with
  `<randsum-*>` tags through `@lit-labs/ssr` (an optional peer) into
  Declarative Shadow DOM. On upgrade, `freshShadowRoot`
  (`src/internal/define.ts`, with `define`, apart from `element.ts` so the
  Rolls by RANDSUM stamp never bundles the roller's stylesheet) empties the
  server copy before Lit's first render, so there is no hydration step and
  nothing is doubled. The stamp gives keyboard focus back to its link if the
  server copy's link had it. It is the one
  entry without a size limit (server only). The site renders every roller
  with it through the Astro `Roller` in
  `apps/site/src/components/rollers/ServerRoller.astro`, alone or as the
  `fallback` of a React island.
- `src/mcp-app.ts`: `<randsum-mcp-app>`, the view an MCP Apps host (Claude)
  shows for the RANDSUM server's `roll` and `roll_game` tools. It speaks the
  MCP Apps postMessage protocol through `src/internal/mcp-host.ts`
  (hand-written: the official `App` class brings the MCP SDK and Zod), shows
  the server's roll in the readout from the records in the result's `_meta`,
  and rolls again by asking the host to call the tool; it never rolls itself.
  It maps the host's style variables onto the `--rsui-*` tokens and keeps the
  accent. `scripts/mcp-app-html.ts` bundles it into the self-contained
  `dist/mcp-app.html` and `dist/mcp-app-page.js` (the `mcp-app-page` subpath,
  the page as a string), which `@randsum/mcp` inlines.
- `src/timeline.ts`: `timeline()`, each die's path through a roll's steps
  (the model behind the Lanes layout, from `src/internal/steps.ts`), for
  renderers that draw it without the elements.
- `src/lanes-text.ts`: `lanesText()`, that model drawn as monospace text.
  The Discord bot wraps it in a code block.
- `src/game-roll.ts`: `describeGameRoll()`, a `@randsum/games` result in
  words: the game's title, its headline (else the outcome), success and the
  effects (`+1 Hope`). The MCP card uses it; partner apps can too.
- `src/table-roller.ts`: `<randsum-table-roller>`, a roll on a table the page
  owns (`rows`, or `columns` for two rolls) through `@randsum/games/tables`,
  firing `randsum-table-roll`. It is the one unstyled element: no shared sheet,
  only `part`s, so partner sites (salvageunion.io) keep their own look. It is
  standalone, not a part.
- `src/game-card.ts`: `<randsum-game-card>`, any `@randsum/games` result (`roll`,
  plus the game's shortcode as `game`) in the readout: total, headline,
  effects and steps. It shares `src/internal/game-result.ts` with the MCP card.
- `src/rolls-by.ts`: `<randsum-rolls-by>`, the "Rolls by RANDSUM" footer stamp:
  "Rolls by" (Gabarito 700 as outlines, so no font) and the mark, one colour
  (`currentColor`), linked to randsum.dev (`href`). `variant` picks the
  mark's finish (`outline`, `knockout`), `mark-only` drops the words. It is
  one line of the surrounding text tall (`1lh`), so it never adds height to a
  footer's line. The standalone files are
  `apps/site/public/brand/rolls-by-randsum*.svg`.
- `src/keys.ts`, `src/presets.ts`, `src/check.ts`: data and logic with no
  framework. `presets` builds from the roller's `NOTATION_DOCS` examples, so
  docs and component never drift.

## Styles

- `src/tokens.css` is the only file that spells a raw colour, size or radius
  (it is excluded from the design plugins in `biome.json`). It declares, on
  `:host`, each private `--_*` name as `var(--rsui-*, default)`. Custom
  properties inherit through Shadow DOM, so a host sets any public `--rsui-*`
  token on the element or any ancestor; the site maps them onto its `--rs-*`
  theme in `apps/site/src/components/rollers/rollers.css`.
- `src/styles.css` uses only the private `--_*` names. `src/internal/styles.ts`
  imports both as text and every element adopts the one sheet. There is no
  stylesheet export.

## Rules

- Every size shows dice keys. Presets are an optional property and appear
  behind a keys / presets switch, keys first.
- Max lays out with container queries, not viewport media queries.
- Mini and compact never change size on a roll: the field and Roll stay on
  top, and the result is a layer (compact: over the keys; mini: a popover on
  the web, a modal card in React Native) that goes when closed or when the
  notation changes.
- A notation is valid only when `validateNotation` passes and a trial roll
  succeeds (`check.ts`), so a combination the roller rejects at roll time shows
  as invalid before the user presses Roll.
- Accessibility: every control has an accessible name and works from the
  keyboard with a visible focus ring; a new total goes through a polite live
  region. Groups are `<div role="group" aria-label>`, never `<section>`, so no
  element adds a landmark and a page can hold many. `__tests__/a11y.test.ts`
  runs axe over every element (colour contrast needs a browser: check the site
  gallery).
- Reactive properties are `declare`d with defaults set in the constructor
  (class fields would shadow Lit's accessors).

## Commands

```bash
bun run --filter @randsum/ui test        # happy-dom, preloaded by bunfig.toml
bun run --filter @randsum/ui build       # clean, bunup, scripts/tag-types.ts, scripts/mcp-app-html.ts
bun run --filter @randsum/ui size
```

The build cleans `dist/` itself (bunup's own clean is not awaited and can
delete fresh chunks), and `scripts/tag-types.ts` appends each element's
`HTMLElementTagNameMap` entry to its `.d.ts`, because bunup drops
`declare global` blocks.

The build needs roller's `dist/` (its subpath types resolve from there), so run
`bun run build` at the root first in a fresh checkout.
