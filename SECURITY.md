# Security Policy

## Supported Versions

RANDSUM ships as scoped packages under `@randsum/*`. Only the versions below receive fixes.

| Package                  | Supported version | Notes                                               |
| ------------------------ | ----------------- | --------------------------------------------------- |
| `@randsum/roller`        | 10.x              | Core dice engine                                    |
| `@randsum/games`         | 10.x              | Game interpretations                                |
| `@randsum/mcp`           | 10.x              | MCP server; bundles roller, games and ui            |
| `@randsum/ui`            | 10.x              | Roller Web Components                               |
| `@randsum/discord`       | 10.x              | Discord bot kit                                     |
| `@randsum/notation-spec` | 0.x               | Notation spec, conformance vectors and runner       |

Security patches land on the latest minor of each supported major; older minors are not backported.

## Reporting a Vulnerability

If you find a vulnerability, report it privately through GitHub's private vulnerability reporting: https://github.com/RANDSUM/randsum/security/advisories/new. Please don't open a public issue or pull request for it, since that discloses it before a fix ships. I'll aim to acknowledge reports within 7 days and ship a fix in the next patch release for the affected package.
