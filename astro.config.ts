import { satteri, satteriHeadingIdsPlugin } from "@astrojs/markdown-satteri";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";
import { postPlugins } from "./src/markdown";

export default defineConfig({
  site: "https://calebdw.dev",
  integrations: [sitemap()],
  markdown: {
    shikiConfig: { theme: "tokyo-night" },
    processor: satteri({
      hastPlugins: [satteriHeadingIdsPlugin(), ...postPlugins],
    }),
  },
});
