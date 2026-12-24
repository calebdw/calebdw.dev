import { site } from "@/data/site";
import { renderCard } from "@/og";

export async function GET() {
  const image = await renderCard(site.name, ...site.tagline.split(/(?<=\.)\s+/));
  return new Response(new Uint8Array(image), { headers: { "Content-Type": "image/png" } });
}
