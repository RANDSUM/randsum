@AGENTS.md

## Claude Code

- Review changes with the built-in `/code-review`.
- Subagents in `.claude/agents/`: `senior-dev` (implementation in an isolated worktree cut from `main`), `ttrpg-enthusiast` (read-only game-mechanics review), `json-schema-expert` (`.randsum.json` specs and the meta-schema).
- Project skills in `.claude/skills/`: `add-modifier` (invoke as `/add-modifier`), and the vendored Cloudflare skills below.
- The `randsum` plugin's skills do not load in this repo's sessions. Load the working tree with `claude --plugin-dir plugins/randsum`.

### Cloudflare Skills

`.claude/skills/` vendors two of Cloudflare's published agent skills, `workers-best-practices` and `wrangler`. `scripts/sync-cloudflare-skills.ts` records why each is kept and why the others are not.

```bash
bun run skills:sync   # re-vendor at the pinned COMMIT; bump it to refresh
```

Read the diff when you do: it is third-party prose that steers an agent.

### Project threads on claude.ai

A claude.ai project thread loads this file, the skills and the subagents, but ignores the repo's hooks, `.claude/settings.json` and `.mcp.json`. The cloud environment's setup script installs Bun, builds the packages and adds `gh` and `op`; Cloudflare work there goes through the Cloudflare connector. So a rule that must always hold belongs in Lefthook, Biome or CI, not in a Claude hook.

### MCP Servers

`.mcp.json` declares one maintainer server, `cloudflare-observability` (Workers logs and analytics, OAuth). Run `/mcp` to authorize or check it.

GitHub work (issues, PRs, releases, Actions) goes through the `gh` CLI, which authenticates on its own on a laptop and in cloud sessions, so no GitHub MCP server is declared.
