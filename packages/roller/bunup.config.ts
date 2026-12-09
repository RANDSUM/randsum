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
  exports: true,
  minify: true,
  sourcemap: 'external',
  target: 'node',
  clean: true
})
