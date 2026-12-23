import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";
import { tags } from "./data/tags";

const writing = defineCollection({
  loader: glob({ pattern: "**/*.{md,mdx}", base: "./src/content/writing" }),
  schema: z
    .object({
      title: z.string(),
      description: z.string(),
      published: z.coerce.date().optional(),
      tags: z.array(z.enum(tags)).max(3).default([]),
      draft: z.boolean().default(false),
    })
    .refine((post) => post.draft || post.published, {
      path: ["published"],
      message: "Add a published date, or set draft: true",
    }),
});

export const collections = { writing };
