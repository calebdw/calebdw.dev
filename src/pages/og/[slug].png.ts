import { getCollection } from "astro:content";
import type { APIContext, InferGetStaticPropsType } from "astro";
import { site } from "@/data/site";
import { renderCard } from "@/og";
import { plainText } from "@/text";

export async function getStaticPaths() {
  const posts = await getCollection("writing", ({ data }) => {
    return !data.draft || import.meta.env.DEV;
  });

  return posts.map((post) => ({
    params: { slug: post.id },
    props: { title: plainText(post.data.title) },
  }));
}

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export async function GET({ props }: APIContext<Props>) {
  const image = await renderCard(props.title, site.name);
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/png" } });
}
