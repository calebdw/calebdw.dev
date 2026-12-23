import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import type { APIContext } from "astro";
import { articles, site } from "@/data/site";
import { plainText } from "@/text";

export async function GET(context: APIContext) {
  const posts = (await getCollection("writing")).filter((post) => !post.data.draft);
  const items = [
    ...posts.map((post) => ({
      title: plainText(post.data.title),
      description: plainText(post.data.description),
      pubDate: post.data.published,
      link: `/writing/${post.id}`,
      categories: [...post.data.tags],
    })),
    ...articles.map((item) => ({
      title: plainText(item.title),
      description: plainText(item.description),
      pubDate: new Date(item.published),
      link: item.href,
      categories: [...item.tags],
    })),
  ].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf());

  return rss({
    title: `${site.name} · writing`,
    description: "Notes on Laravel, Neovim, and the tools I work on.",
    site: context.site ?? site.url,
    items,
    customData: `<language>en-us</language>`,
  });
}
