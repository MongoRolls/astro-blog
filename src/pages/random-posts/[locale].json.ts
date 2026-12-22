import type { APIRoute, GetStaticPaths } from 'astro'
import type { Locale } from '../../i18n/config'
import { locales } from '../../i18n/config'
import { getPublishedBlogPosts } from '../../publishing/queries'
import { getPostUrl } from '../../publishing/urls'

export const getStaticPaths = (() => locales.map(locale => ({
  params: { locale },
  props: { locale },
}))) satisfies GetStaticPaths

export const GET: APIRoute<{ locale: Locale }> = async ({ props }) => {
  const posts = await getPublishedBlogPosts(props.locale)
  return Response.json(posts.map(getPostUrl))
}
