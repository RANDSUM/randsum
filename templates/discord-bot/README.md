# A RANDSUM Discord dice bot

A Discord bot on Cloudflare Workers, built with
[`@randsum/discord`](https://randsum.dev/tools/discord-kit/). It answers
Discord's slash commands over HTTP: no gateway connection, nothing to keep
running.

It comes with `/roll` (any [dice notation](https://notation.randsum.dev/)) and
`/dh` (Daggerheart, made from the game's spec). Add your own in `src/bot.ts`.

## Set up

1. Create an application in the
   [Discord Developer Portal](https://discord.com/developers/applications).
2. Copy its **Public Key** into `wrangler.jsonc` under `vars`.
3. Install and deploy:

   ```bash
   bun install
   bunx wrangler deploy
   ```

4. Paste the Worker's URL into the application's **Interactions Endpoint
   URL** and save. Discord checks it straight away.
5. Register the commands (the token is under **Bot**; it is used only here,
   never by the Worker):

   ```bash
   DISCORD_APPLICATION_ID=… DISCORD_TOKEN=… bun run register
   ```

6. Invite the bot with the `applications.commands` scope.

## Add a game

Any [`@randsum/games`](https://randsum.dev/games/) game becomes a command in
one call:

```ts
import * as fifth from '@randsum/games/fifth'

gameCommand({ name: 'd20', game: 'fifth', inputs: fifth.inputs, roll: fifth.roll })
```

Run `bun run register` again after you add or change a command.

Credit welcome: show the
[Dice by RANDSUM](https://randsum.dev/games/built-with/) mark on your site.
