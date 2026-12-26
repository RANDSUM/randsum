// Builds src/view.generated.ts: the page an MCP Apps host (Claude, among
// others) loads in a sandboxed frame when `roll` or `roll_game` runs, exported
// as one HTML string. Hosts read the page from a ui:// resource and allow no
// outside scripts by default, so `<randsum-mcp-app>` from @randsum/ui and
// everything it imports (Lit, the roller's trace) are bundled into one inline
// module.
//
// @randsum/ui ships a prebuilt page too, but that one carries the roller it
// was published with. Building it here bundles this repo's roller and games
// (the root `overrides` resolve ui's own to the workspace), so the card always
// describes a roll exactly as the tool that made it.
import { join } from 'node:path'

const root = join(import.meta.dir, '..')

const build = await Bun.build({
  entrypoints: [Bun.resolveSync('@randsum/ui/mcp-app', root)],
  target: 'browser',
  format: 'esm',
  minify: true,
  // Lit ships a development build, with console warnings, unless told otherwise.
  define: { 'process.env.NODE_ENV': '"production"' }
})
const [output] = build.outputs
if (!build.success || output === undefined) {
  for (const log of build.logs) console.error(log)
  process.exit(1)
}

// A literal "</script" inside the bundle would end the inline script early.
const script = (await output.text()).replaceAll('</script', '<\\/script')

if (script.includes('dev mode')) {
  console.error('view-page: the page bundles a development build of Lit')
  process.exit(1)
}

// The body stays transparent so the conversation shows through, and
// color-scheme covers the first paint before the host's theme arrives.
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>RANDSUM roll</title>
<style>html,body{margin:0;background:transparent}</style>
</head>
<body>
<randsum-mcp-app></randsum-mcp-app>
<script type="module">${script}</script>
</body>
</html>
`

await Bun.write(
  join(root, 'src/view.generated.ts'),
  `// The <randsum-mcp-app> page, built by scripts/view-page.ts. Do not edit.\nconst page: string = ${JSON.stringify(page)}\nexport default page\n`
)
console.log(`src/view.generated.ts ${(page.length / 1024).toFixed(1)} KB`)
