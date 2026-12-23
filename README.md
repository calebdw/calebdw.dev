# calebdw.dev

Personal site. Astro, Tokyo Night, Cloudflare Pages.

```
npm install
npm run dev
```

`dev` listens on the LAN (`--host`). Build is `npm run build` → `dist`.

## Writing

Posts live in `src/content/writing`. `style-guide.md` is a permanent draft showing every element, at `/writing/style-guide` in dev only.

Callouts use GitHub's syntax, with an optional title:

```md
> [!TIP] Measure first
> Types: NOTE, TIP, IMPORTANT, WARNING, CAUTION.
```

A blockquote without a marker is a plain quote.

In dev, every post ends with a preview of its link card on X, LinkedIn, Discord and Slack.

Rendered posts are cached. After changing `src/markdown.ts`, run `npm run dev -- --force`.
