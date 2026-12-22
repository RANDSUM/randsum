import { defineConfig } from 'bunup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  dts: true,
  minify: false,
  sourcemap: 'external',
  target: 'browser',
  // The build script empties dist first: bunup's own clean does not wait for the
  // delete to finish, so it can remove files it has just written.
  clean: false,
  // @randsum/ui's headless entries (lanes-text, game-roll, timeline) are
  // bundled in, so a bot installs neither Lit nor the web components.
  // @randsum/roller stays a real dependency, shared with the bot's own rolls.
  noExternal: [/^@randsum\/ui/]
})
