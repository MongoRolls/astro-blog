import type { Locale } from '../i18n/config'
import { getCollection } from 'astro:content'

// 生产构建固定发布时间截面。开发模式同时预览草稿与定时文章。
const buildCutoff = import.meta.env.PROD ? new Date() : undefined

let publishedPosts: ReturnType<typeof loadPublishedPosts> | undefined
let publishedPages: ReturnType<typeof loadPublishedPages> | undefined

async function loadPublishedPosts() {
  const posts = await getCollection('blog', ({ data }) =>
    import.meta.env.DEV || (!data.draft && data.publishDate <= (buildCutoff ?? new Date())))
  return posts.sort((a, b) => b.data.publishDate.getTime() - a.data.publishDate.getTime())
}

function loadPublishedPages() {
  return getCollection('pages', ({ data }) => import.meta.env.DEV || !data.draft)
}

export async function getPublishedBlogPosts(locale: Locale | 'all') {
  const posts = await (import.meta.env.DEV ? loadPublishedPosts() : publishedPosts ??= loadPublishedPosts())
  return locale === 'all' ? posts.slice() : posts.filter(post => post.data.lang === locale)
}

export async function getPublishedPages(locale: Locale | 'all') {
  const pages = await (import.meta.env.DEV ? loadPublishedPages() : publishedPages ??= loadPublishedPages())
  return locale === 'all' ? pages.slice() : pages.filter(page => page.data.lang === locale)
}
