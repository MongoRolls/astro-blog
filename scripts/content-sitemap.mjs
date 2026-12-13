import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sitemap from '@astrojs/sitemap'
import { parse } from 'parse5'
import { stripLocalePrefix } from '../src/i18n/config.ts'

/** 从页面自己的 head 取规范链接与译文，包括通过 translationKey 跨 slug 关联的页面。 */
export function sitemapPage(html) {
  const root = parse(html).childNodes.find(node => node.tagName === 'html')
  const head = root?.childNodes.find(node => node.tagName === 'head')
  let canonical
  const alternates = []
  for (const node of head?.childNodes ?? []) {
    if (node.tagName !== 'meta' && node.tagName !== 'link')
      continue
    const attrs = Object.fromEntries(node.attrs.map(attr => [attr.name, attr.value]))
    if (node.tagName === 'meta') {
      if (attrs.name === 'robots' && /\b(?:noindex|none)\b/i.test(attrs.content ?? ''))
        return
      continue
    }
    if (attrs.rel === 'canonical')
      canonical = attrs.href
    if (attrs.rel === 'alternate' && attrs.href && attrs.hreflang && attrs.hreflang !== 'x-default')
      alternates.push({ lang: attrs.hreflang, url: attrs.href })
  }
  if (canonical)
    return { url: canonical, links: alternates.length > 1 ? alternates : undefined }
}

function key(url) {
  return new URL(url).href.replace(/\/+$/, '')
}

export function contentSitemap() {
  const pages = new Map()
  const integration = sitemap({
    serialize(item) {
      const page = pages.get(key(item.url))
      if (!page)
        return
      const pathname = stripLocalePrefix(new URL(page.url).pathname).replace(/\/+$/, '') || '/'
      if (pathname === '/')
        return { ...item, ...page, changefreq: 'weekly', priority: 1 }
      if (['/blog', '/post', '/media', '/about'].includes(pathname))
        return { ...item, ...page, changefreq: 'weekly', priority: 0.8 }
      return { ...item, ...page, changefreq: 'monthly', priority: pathname.startsWith('/blog/') ? 0.7 : 0.5 }
    },
  })

  const generate = integration.hooks['astro:build:done']
  integration.hooks['astro:build:done'] = async (context) => {
    pages.clear()
    const directory = fileURLToPath(context.dir)
    for (const file of await readdir(directory, { recursive: true })) {
      if (file.endsWith('.html')) {
        const page = sitemapPage(await readFile(path.join(directory, file), 'utf8'))
        if (page)
          pages.set(key(page.url), page)
      }
    }
    return generate(context)
  }
  return integration
}
