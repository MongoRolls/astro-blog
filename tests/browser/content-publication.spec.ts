import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'

test('生产 HTML、双语站点地图、RSS 和回退搜索发布同一批文章', async ({ page }) => {
  const root = path.resolve('dist')
  const files = await readdir(root, { recursive: true })
  const read = (file: string) => readFile(path.join(root, file), 'utf8')
  const [html, sitemaps, feeds, search] = await Promise.all([
    Promise.all(files.filter(file => file.endsWith('.html')).map(read)),
    Promise.all(files.filter(file => /^sitemap-\d+\.xml$/.test(file)).map(read)),
    Promise.all(['rss.xml', 'en/rss.xml'].map(read)),
    Promise.all(['search-index.json', 'en/search-index.json'].map(read)),
  ])

  const snapshot = await page.evaluate(({ html, sitemaps, feeds }) => {
    const parser = new DOMParser()
    const xml = (source: string) => {
      const document = parser.parseFromString(source, 'application/xml')
      if (document.querySelector('parsererror'))
        throw new Error('生成的 XML 无法解析')
      return document
    }
    const pages = html.flatMap((source) => {
      const document = parser.parseFromString(source, 'text/html')
      const canonical = document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')
      const lang = document.documentElement.lang
      if (!lang || !canonical || document.head.querySelector('meta[http-equiv="refresh" i]'))
        return []
      const alternates: Record<string, string> = Object.fromEntries([...document.head.querySelectorAll('link[hreflang]')]
        .map(link => [link.getAttribute('hreflang')!, link.getAttribute('href')!])
        .filter(([language]) => language !== 'x-default'))
      return [{
        canonical,
        lang,
        title: document.querySelector('[data-pagefind-meta="title"]')?.textContent?.trim(),
        published: document.querySelector('meta[property="article:published_time"]')?.getAttribute('content'),
        alternates,
      }]
    })
    const sitemap = sitemaps.flatMap(source => [...xml(source).getElementsByTagName('url')].map(node => ({
      canonical: node.getElementsByTagName('loc')[0].textContent!,
      alternates: Object.fromEntries([...node.getElementsByTagNameNS('http://www.w3.org/1999/xhtml', 'link')]
        .map(link => [link.getAttribute('hreflang')!, link.getAttribute('href')!])),
    })))
    const rss = feeds.map((source) => {
      const channel = xml(source).getElementsByTagName('channel')[0]
      return {
        lang: channel.getElementsByTagName('language')[0].textContent!,
        items: [...channel.getElementsByTagName('item')].map(node => ({
          url: node.getElementsByTagName('link')[0].textContent!,
          title: node.getElementsByTagName('title')[0].textContent!,
          published: node.getElementsByTagName('pubDate')[0].textContent!,
        })),
      }
    })
    return { pages, sitemap, rss }
  }, { html, sitemaps, feeds })

  const pages = new Map(snapshot.pages.map(item => [item.canonical, item]))
  expect(pages.size).toBe(snapshot.pages.length)
  expect(snapshot.sitemap.map(item => item.canonical).sort()).toEqual([...pages.keys()].sort())
  for (const { canonical, alternates } of snapshot.sitemap) {
    const source = pages.get(canonical)!
    expect(alternates, canonical).toEqual(Object.keys(source.alternates).length > 1 ? source.alternates : {})
    for (const [lang, target] of Object.entries(source.alternates)) {
      expect(pages.get(target)?.lang, target).toBe(lang)
      expect(pages.get(target)?.alternates[source.lang], target).toBe(canonical)
    }
  }

  for (const [index, { lang, items }] of snapshot.rss.entries()) {
    const articles = snapshot.pages.filter(item => item.lang === lang && item.published)
    expect(items.map(item => item.url).sort()).toEqual(articles.map(item => item.canonical).sort())
    for (const item of items) {
      const document = pages.get(item.url)!
      expect(item.title, item.url).toBe(document.title)
      expect(new Date(document.published!).toUTCString(), item.url).toBe(item.published)
    }
    const hits: { url: string, meta: { title: string } }[] = JSON.parse(search[index])
    const indexed = new Set<string>()
    for (const hit of hits) {
      const canonical = new URL(hit.url, snapshot.pages[0].canonical).href
      expect(pages.get(canonical)?.lang, hit.url).toBe(lang)
      expect(pages.get(canonical)?.title, hit.url).toBe(hit.meta.title)
      indexed.add(canonical)
    }
    expect(indexed.size).toBe(hits.length)
    expect(articles.filter(item => !indexed.has(item.canonical))).toEqual([])
  }
})
