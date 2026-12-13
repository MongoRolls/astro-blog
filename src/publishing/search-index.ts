import type { Locale } from '../i18n/config'
import { getPostExcerpt } from './metadata'
import { getPublishedBlogPosts, getPublishedPages } from './queries'
import { getPageUrl, getPostUrl } from './urls'

export async function buildSearchIndex(locale: Locale) {
  const [posts, pages] = await Promise.all([
    getPublishedBlogPosts(locale),
    getPublishedPages(locale),
  ])

  return [
    ...posts.map(post => ({
      excerpt: getPostExcerpt(post.data) ?? '',
      meta: { title: post.data.title },
      searchText: post.body,
      url: getPostUrl(post),
    })),
    ...pages.map(page => ({
      excerpt: page.data.seo?.description ?? '',
      meta: { title: page.data.title },
      searchText: page.body,
      url: getPageUrl(page),
    })),
  ]
}
