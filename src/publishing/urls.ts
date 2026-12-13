import type { CollectionEntry } from 'astro:content'
import { localizedPath } from '../i18n/config'
import { getContentSlug } from './metadata'

export function getPostUrl(post: CollectionEntry<'blog'>) {
  return localizedPath(post.data.lang, `/blog/${getContentSlug(post)}/`)
}

export function getPageUrl(page: CollectionEntry<'pages'>) {
  return localizedPath(page.data.lang, `/${getContentSlug(page)}/`)
}
