import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://calebdw.dev",
  integrations: [sitemap()],
});
