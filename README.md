# calebdw.dev

Personal site. Astro, Tokyo Night, Cloudflare Pages.

```
npm install
npm run dev
```

`dev` listens on the LAN (`--host`). Build is `npm run build` → `dist`.

## Writing

Posts live in `src/content/writing`. Callouts use GitHub's syntax, with an optional title:

```md
> [!TIP] Measure first
> Types: NOTE, TIP, IMPORTANT, WARNING, CAUTION.
```

A blockquote without a marker is a plain quote.

Rendered posts are cached. After changing `src/markdown.ts`, run `npm run dev -- --force`.
