import { getCollection } from "astro:content";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { nav } from "@/data/site";
import About from "@/pages/about.astro";
import Cv from "@/pages/cv.astro";
import Home from "@/pages/index.astro";
import Projects from "@/pages/projects.astro";
import Uses from "@/pages/uses.astro";
import { isVisible } from "@/posts";
import { htmlText, straightQuotes } from "@/text";

const pages = { home: Home, about: About, projects: Projects, uses: Uses, cv: Cv };

const heading = /<h[2-6]\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h[2-6]>/g;

function sections(html: string) {
  const found = [...html.matchAll(heading)];
  return [
    { id: "", title: "", html: html.slice(0, found[0]?.index) },
    ...found.map((match, i) => ({
      id: match[1] ?? "",
      title: htmlText(match[2] ?? ""),
      html: html.slice(match.index + match[0].length, found[i + 1]?.index),
    })),
  ];
}

export async function GET() {
  const container = await AstroContainer.create();
  const pageHits = await Promise.all(
    nav.flatMap((item) => {
      if (item.id === "writing") return [];
      return [
        container.renderToString(pages[item.id], { partial: false }).then((html) => ({
          id: `text-${item.id}`,
          label: item.label,
          hint: item.file,
          href: item.href,
          hay: straightQuotes(htmlText(html.match(/<main\b[^>]*>([\s\S]*)<\/main>/)?.[1] ?? "")),
          page: true,
        })),
      ];
    }),
  );

  const posts = await getCollection("writing", isVisible);
  const postHits = posts.flatMap((post) =>
    sections(post.rendered?.html ?? "").map((section) => ({
      id: `text-${post.id}-${section.id}`,
      label: section.title || post.data.title,
      hint: section.title ? post.data.title : "writing",
      href: `/writing/${post.id}${section.id ? `#${section.id}` : ""}`,
      hay: straightQuotes(htmlText(section.html)),
    })),
  );

  return Response.json([...postHits, ...pageHits]);
}
