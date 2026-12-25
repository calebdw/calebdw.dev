# calebdw.dev

Personal site. Astro, Tokyo Night, Cloudflare Pages.

```
npm install
npm run dev
```

`dev` listens on the LAN (`--host`). Phones only allow the share menu and a few other features over https, so to test those run `npm run dev:https` as well and open the address it prints. It needs `mkcert`, and the phone will warn about the certificate. Build is `npm run build` → `dist`.

## Writing

Posts live in `src/content/writing`. `style-guide.md` is a permanent draft showing every element, at `/writing/style-guide` in dev only.

Callouts use GitHub's syntax, with an optional title:

```md
> [!TIP] Measure first
> Types: NOTE, TIP, IMPORTANT, WARNING, CAUTION.
```

A blockquote without a marker is a plain quote. End it with `> — Name` to credit someone.

Each post gets its own link card image, built from its title by `src/og.ts`. Every other page shares `/og.png`, built the same way from `name` and `tagline` in `src/data/site.ts`.

In dev, the home page and every post end with a preview of its link card on X, LinkedIn, Discord and Slack.

To title a table, put `Table: Your title` on its own line above it, with a blank line between. A normal footnote (`[^name]`) in a table goes right under that table, with a symbol instead of a number.

A post with a `published` date is live. Left empty (`published:`) it is a draft, which only appears in dev, listed first.

Give a post up to three `tags`. The allowed ones are listed in `src/data/tags.ts`, and any other fails the build. Each tag in use gets a page at `/writing/tags/<tag>`.

Descriptions can use backticks for inline code. Link cards and the feed show them as plain text.

For keyboard keys, use `<kbd>Ctrl</kbd> + <kbd>P</kbd>`.
