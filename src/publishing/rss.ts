import type { APIContext } from 'astro'
import type { Locale } from '../i18n/config'
import { getRssString } from '@astrojs/rss'
import { getSiteConfig } from '../data/site-config'
import { localizedPath } from '../i18n/config'
import { getPostExcerpt } from './metadata'
import { getPublishedBlogPosts } from './queries'
import { getPostUrl } from './urls'

export async function createRss(locale: Locale, context: APIContext) {
  const siteConfig = getSiteConfig(locale)
  const homeUrl = new URL(localizedPath(locale), context.site ?? siteConfig.website ?? 'https://mongorolls.cn')
  const posts = await getPublishedBlogPosts(locale)

  const xml = await getRssString({
    title: `${siteConfig.title}${locale === 'en' ? ' — English' : ''}`,
    description: siteConfig.description,
    site: homeUrl,
    xmlns: { dc: 'http://purl.org/dc/elements/1.1/' },
    customData: `<language>${siteConfig.language}</language>`,
    items: posts.map(item => ({
      title: item.data.title,
      description: getPostExcerpt(item.data) || (locale === 'en' ? 'No description' : '暂无描述'),
      link: getPostUrl(item),
      pubDate: item.data.publishDate,
      author: item.data.author || siteConfig.author || 'MongoRolls',
    })),
  })

  // 保留 RSS 库对署名文本的 XML 转义，但避免将人名写入只接受邮箱的 author 元素。
  return new Response(xml.replaceAll(/<(\/?)author>/g, '<$1dc:creator>'), {
    headers: { 'Content-Type': 'application/xml' },
  })
}
