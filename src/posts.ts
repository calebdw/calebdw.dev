import { getCollection } from "astro:content";
import { articles } from "@/data/site";
import type { Tag } from "@/data/tags";

export interface PostSummary {
  title: string;
  description: string;
  tags: readonly Tag[];
  draft: boolean;
  published?: Date;
  minutes: number;
  href: string;
  venue: string | null;
}

export const isVisible = ({ data }: { data: { published?: Date } }) =>
  import.meta.env.DEV || Boolean(data.published);

const WORDS_PER_MINUTE = 230;

export function readingMinutes(body = "") {
  const words = body
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/^```[\s\S]*?^```/gm, "")
    .replace(/^\|.*$/gm, "")
    .split(/\s+/)
    .filter((word) => /\w/.test(word)).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export const formatDate = (date: Date) =>
  date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

const newestFirst = (a: PostSummary, b: PostSummary) =>
  Number(b.draft) - Number(a.draft) ||
  (b.published?.valueOf() ?? 0) - (a.published?.valueOf() ?? 0) ||
  a.title.localeCompare(b.title);

export async function listPosts(): Promise<PostSummary[]> {
  const local = (await getCollection("writing", isVisible)).map((post) => ({
    ...post.data,
    draft: !post.data.published,
    minutes: readingMinutes(post.body),
    href: `/writing/${post.id}`,
    venue: null,
  }));

  const guest = articles.map((item) => ({
    title: item.title,
    description: item.description,
    tags: item.tags,
    draft: false,
    published: new Date(item.published),
    minutes: item.minutes,
    href: item.href,
    venue: new URL(item.href).hostname.replace(/^www\./, ""),
  }));

  return [...local, ...guest].sort(newestFirst);
}
