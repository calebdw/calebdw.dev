import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { site } from "@/data/site";
import { listPosts } from "@/posts";
import { plainText } from "@/text";

export async function GET(context: APIContext) {
  const items = (await listPosts())
    .filter((post) => !post.draft)
    .map((post) => ({
      title: post.title,
      description: plainText(post.description),
      pubDate: post.published,
      link: post.href,
      categories: [...post.tags],
    }));

  return rss({
    title: `${site.name} · writing`,
    description: "Notes on Laravel, Neovim, and the tools I work on.",
    site: context.site ?? site.url,
    items,
    customData: `<language>en-us</language>`,
  });
}
