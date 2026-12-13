import { glob } from 'astro/loaders'

import { z } from 'astro/zod'
import { defineCollection } from 'astro:content'

// slug 与 route 属于公开 URL；文件路径用作集合 ID，避免中英同名条目互相覆盖。
function markdownFiles(base: string) {
  return glob({ base, pattern: '**/*.{md,mdx}', generateId: ({ entry }) => entry })
}

const localeSchema = z.enum(['zh-CN', 'en'])

const seoImageCreditSchema = z.object({
  author: z.string(),
  url: z.url().optional(),
})

const seoSchema = z.object({
  title: z.string().min(5).max(120).optional(),
  description: z.string().min(5).max(160).optional(),
  image: z
    .object({
      src: z.string(),
      alt: z.string().optional(),
      credit: seoImageCreditSchema.optional(),
    })
    .optional(),
  pageType: z.enum(['website', 'article']).default('website'),
})

// 博客 Collection
const blog = defineCollection({
  loader: markdownFiles('./src/content/blog'),
  schema: z.object({
    title: z.string(),
    commentKey: z.string().regex(/^[a-z0-9][a-z0-9-]{0,89}$/).optional(),
    excerpt: z.string().optional(),
    description: z.string().optional(),
    publishDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    author: z.string().default('MongoRolls'),
    image: z.string().optional(),
    slug: z.string().optional(),
    route: z.string().optional(),
    draft: z.boolean().default(false),
    isFeatured: z.boolean().default(false),
    linkPreviews: z.record(z.string(), z.object({
      title: z.string().optional(),
      description: z.string().optional(),
      image: z.string().optional(),
    })).optional(),
    tags: z.array(z.string()).default([]),
    keywords: z.array(z.string()).optional(),
    lang: localeSchema.default('zh-CN'),
    translationKey: z.string().optional(),
    seo: seoSchema.optional(),
  }),
})

const pages = defineCollection({
  loader: markdownFiles('./src/content/pages'),
  schema: z.object({
    title: z.string(),
    draft: z.boolean().default(false),
    lang: localeSchema.default('zh-CN'),
    slug: z.string().optional(),
    route: z.string().optional(),
    translationKey: z.string().optional(),
    seo: seoSchema.optional(),
  }),
})

export const collections = { blog, pages }
