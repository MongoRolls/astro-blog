import type { Locale } from '../i18n/config'
import { alternateLocale } from '../i18n/config'
import { getRouteParameter, indexTranslations } from './metadata'
import { getPublishedBlogPosts, getPublishedPages } from './queries'
import { getRelatedPostLists } from './tags'
import { getPostUrl } from './urls'

export async function getBlogPostStaticPaths(locale: Locale) {
  const published = await getPublishedBlogPosts('all')
  const posts = published.filter(post => post.data.lang === locale)
  const translationFor = indexTranslations(published)
  const otherLocale = alternateLocale(locale)
  // 只比较 pathname。用 URL 与正文链接一致地编码 Unicode 和空格。
  const postsByPath = new Map(published.map(post => [new URL(getPostUrl(post), 'http://localhost').pathname, post]))
  const postCount = posts.length
  const relatedPosts = getRelatedPostLists(posts)
  const postUrls = posts.map(getPostUrl)

  return posts.map((post, index) => ({
    params: { id: getRouteParameter(post, 'blog') },
    props: {
      post,
      translation: translationFor(post, otherLocale),
      postsByPath,
      prevPost: index + 1 !== postCount ? posts[index + 1] : null,
      nextPost: index !== 0 ? posts[index - 1] : null,
      relatedPosts: relatedPosts[index],
      randomPostUrls: postUrls.filter((_, candidateIndex) => candidateIndex !== index),
    },
  }))
}

export async function getContentPageStaticPaths(locale: Locale) {
  const published = await getPublishedPages('all')
  const pages = published.filter(page => page.data.lang === locale)
  const translationFor = indexTranslations(published)
  const otherLocale = alternateLocale(locale)
  return pages.map(page => ({
    params: { id: getRouteParameter(page, 'pages') },
    props: { page, translation: translationFor(page, otherLocale) },
  }))
}
