import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { tags } from "./data/tags";

const published = z
  .union([z.date(), z.string().pipe(z.coerce.date()), z.literal(false), z.null()])
  .transform((value) => value || undefined);

const writing = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/writing" }),
  schema: z.strictObject({
    title: z.string(),
    description: z.string(),
    published: published.optional(),
    tags: z.array(z.enum(tags)).max(3).default([]),
  }),
});

export const collections = { writing };
