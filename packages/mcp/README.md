<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/RANDSUM/randsum/main/apps/site/public/brand/randsum-mark-knockout-light.svg">
    <img width="64" height="64" src="https://raw.githubusercontent.com/RANDSUM/randsum/main/apps/site/public/brand/randsum-mark-knockout.svg" alt="RANDSUM: a die whose pips spell R">
  </picture>
  <h1>@randsum/mcp</h1>

[![npm](https://img.shields.io/npm/v/@randsum/mcp)](https://www.npmjs.com/package/@randsum/mcp)
[![CI](https://github.com/RANDSUM/randsum/actions/workflows/ci.yml/badge.svg)](https://github.com/RANDSUM/randsum/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/@randsum/roller)](https://github.com/RANDSUM/randsum/blob/main/LICENSE)

[Docs](https://randsum.dev/tools/mcp/) · [Releases](https://github.com/RANDSUM/randsum/releases)

</div>

A [Model Context Protocol](https://modelcontextprotocol.io) (MCP) stdio server
that exposes the RANDSUM dice-rolling ecosystem to AI agents. It wraps
[`@randsum/roller`](../roller) and [`@randsum/games`](../games) so an assistant
can roll dice, validate notation, and roll for specific tabletop game systems.

The server speaks MCP over stdio and is published as a CLI binary
(`randsum-mcp`), so any MCP client can launch it with `bunx`/`npx`. The same
server is also hosted at `https://api.randsum.dev/mcp` for clients that take a
URL instead, such as a Claude connector.

## Tools

| Tool        | Input                                     | Returns                                                              |
| ----------- | ----------------------------------------- | -------------------------------------------------------------------- |
| `roll`      | `{ notation: string, seed?: number }`     | `total`, per-pool `pools`, and a human-readable `description`        |
| `validate`  | `{ notation: string }`                    | `valid`, `description` (when valid), `suggestion`/`error` (when not) |
| `roll_game` | `{ game: GameShortcode, params: object }` | game-interpreted `total`, `result`, `details`, `initialRolls` and the kept `rolls` |

Every tool is annotated read-only and closed-world (`readOnlyHint: true`, `openWorldHint: false`), which clients may use to skip confirmation prompts, and the server sends `instructions` telling the model to call a tool for every roll instead of inventing one.

### In Claude and other MCP Apps hosts

`roll` and `roll_game` come with an [MCP App](https://modelcontextprotocol.io/extensions/apps): a
card that shows the total and every step of the dice, themed to match the host, with a Roll again
button that asks the server for a fresh roll. It is the `<randsum-mcp-app>` element from
[`@randsum/ui`](https://www.npmjs.com/package/@randsum/ui), served inline as the
`ui://randsum/roll.html` resource. Clients without MCP Apps support get the same text and
structured results as before.

### `roll`

Rolls [RANDSUM dice notation](https://notation.randsum.dev/) (e.g. `4d6L`,
`2d20+5`, `1d100`). Pass an integer `seed` for a deterministic, reproducible
roll.

```json
{ "notation": "4d6L", "seed": 42 }
```

### `validate`

Checks whether a notation string is valid, returning a description when it is
and a suggested fix when it is not (e.g. `2d6 + 3` → `2d6+3`).

### `roll_game`

Rolls for one game system and interprets the dice per that game. `game` is one
of `blades`, `daggerheart`, `fate`, `fifth`, `pbta`, `root-rpg`,
`salvageunion`. Only the `params` fields relevant to the chosen game are read:

| Game           | Relevant `params`                                                                 |
| -------------- | --------------------------------------------------------------------------------- |
| `blades`       | `rating`                                                                          |
| `daggerheart`  | `modifier`, `amplifyHope`, `amplifyFear`, `rollingWith`, `difficulty`, `reaction` |
| `fate`         | `modifier`                                                                        |
| `fifth`        | `modifier`, `rollingWith`, `crit`                                                 |
| `pbta`         | `stat` (required), `forward`, `ongoing`, `rollingWith`                            |
| `root-rpg`     | `bonus` (required), `rollingWith`                                                 |
| `salvageunion` | `tableName` (required)                                                            |

`rollingWith` is `"Advantage"` or `"Disadvantage"`.
Each game's ranges, enums and required fields come from its spec (the
`inputs` export of `@randsum/games/<game>`), and `params` is checked against
the chosen game before it rolls.

```json
{ "game": "fifth", "params": { "modifier": 3, "rollingWith": "Advantage" } }
```

## Configuration

### Hosted (no install)

The same server runs at `https://api.randsum.dev/mcp` over Streamable HTTP,
served by the [`apps/api`](../../apps/api) Worker from this package's
`./remote` export. It is public and needs no key.

- **Claude (claude.ai, Desktop, mobile):** Settings → Connectors → Add custom
  connector, with the URL `https://api.randsum.dev/mcp`.
- **Claude Code:** `claude mcp add --transport http randsum https://api.randsum.dev/mcp`

### Claude Code

```bash
claude mcp add randsum -- bunx -y @randsum/mcp
```

### Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "randsum": {
      "command": "bunx",
      "args": ["-y", "@randsum/mcp"]
    }
  }
}
```

Any MCP client that can spawn a stdio server works — point it at the
`randsum-mcp` binary (or `bunx @randsum/mcp` / `npx @randsum/mcp`).

## Development

```bash
bun run dev     # run the server from source over stdio
bun run build   # bundle to dist/ (ESM, @randsum/* inlined, SDK external)
bun run test    # unit tests for each tool handler
bun run check   # build + typecheck + test
```

To smoke-test the server manually, pipe a JSON-RPC `initialize` message in:

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"probe","version":"0"}}}' \
  | bun src/index.ts
```

## License

MIT
