import type { Locale } from '../i18n/config'
import { getCollection } from 'astro:content'

// 生产构建固定发布时间截面。开发模式同时预览草稿与定时文章。
const buildCutoff = import.meta.env.PROD ? new Date() : undefined

export async function getPublishedBlogPosts(locale: Locale | 'all') {
  const now = buildCutoff ?? new Date()
  const posts = await getCollection('blog', ({ data }) =>
    (locale === 'all' || data.lang === locale)
    && (import.meta.env.DEV || (!data.draft && data.publishDate <= now)))
  return posts.sort((a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime())
}

export async function getPublishedPages(locale: Locale | 'all') {
  return getCollection('pages', ({ data }) =>
    (locale === 'all' || data.lang === locale)
    && (import.meta.env.DEV || !data.draft))
}
