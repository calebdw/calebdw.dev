import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { satteri, satteriHeadingIdsPlugin } from "@astrojs/markdown-satteri";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import { postPlugins } from "./src/markdown";

const pluginFile = new URL("./src/markdown.ts", import.meta.url);
const pluginHash = createHash("sha256").update(readFileSync(pluginFile)).digest("hex");

export default defineConfig({
  site: "https://calebdw.dev",
  integrations: [
    sitemap(),
    {
      name: "watch-markdown-plugins",
      hooks: {
        "astro:config:setup": ({ addWatchFile }) => addWatchFile(pluginFile),
      },
    },
  ],
  markdown: {
    shikiConfig: { theme: "tokyo-night" },
    processor: satteri({
      hastPlugins: [
        satteriHeadingIdsPlugin(),
        ...postPlugins,
        { name: `cache-key-${pluginHash}`, before() {} },
      ],
    }),
  },
});
