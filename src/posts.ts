import { getCollection } from "astro:content";
import { articles } from "@/data/site";
import type { Tag } from "@/data/tags";

export interface PostSummary {
  title: string;
  description: string;
  tags: readonly Tag[];
  draft: boolean;
  published: Date;
  href: string;
  venue: string | null;
}

export async function listPosts(): Promise<PostSummary[]> {
  const local = (await getCollection("writing"))
    .filter((post) => !post.data.draft || import.meta.env.DEV)
    .map((post) => ({ ...post.data, href: `/writing/${post.id}`, venue: null }));

  const guest = articles.map((item) => ({
    title: item.title,
    description: item.description,
    tags: item.tags,
    draft: false,
    published: new Date(item.published),
    href: item.href,
    venue: new URL(item.href).hostname.replace(/^www\./, ""),
  }));

  return [...local, ...guest].sort((a, b) => b.published.valueOf() - a.published.valueOf());
}
