import { defineConfig } from 'bunup'

export default defineConfig({
  entry: [
    'src/index.ts',
    'src/roll/index.ts',
    'src/errors.ts',
    'src/validate.ts',
    'src/tokenize.ts',
    'src/docs/index.ts',
    'src/trace/index.ts',
    'src/random.ts',
    'src/results.ts'
  ],
  // Keep dist flat (dist/results.js, not dist/src/results.js) as entries are added.
  sourceBase: './src',
  format: ['esm'],
  dts: true,
  // `exports: true` is off: package.json#exports is hand-maintained, as in games.
  minify: true,
  sourcemap: 'external',
  target: 'node',
  // The build script empties dist first: bunup's own clean does not wait for the
  // delete to finish, so it can remove files it has just written.
  clean: false
})
