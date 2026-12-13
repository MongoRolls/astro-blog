import assert from 'node:assert/strict'
import test from 'node:test'
import { sitemapPage } from '../../scripts/content-sitemap.mjs'

test('sitemap 使用声明的跨路径译文，过滤同语言缺省链接与正文里的其他语言导航', () => {
  const source = 'https://example.test/blog/original/'
  const translated = 'https://example.test/en/blog/translation/'
  const head = `<link rel="canonical" href="${source}">
    <link rel="alternate" hreflang="zh-CN" href="${source}">
    <link rel="alternate" hreflang="x-default" href="${source}">`
  const body = '<body><a hreflang="en" href="/en/blog/">English</a></body>'
  assert.deepEqual(sitemapPage(`<head>${head}</head>${body}`), { url: source, links: undefined })
  assert.deepEqual(sitemapPage(`<head>${head}<link hreflang="en" href="${translated}" rel="alternate"></head>${body}`), {
    url: source,
    links: [{ lang: 'zh-CN', url: source }, { lang: 'en', url: translated }],
  })
})

test('跳转页的 canonical 不覆盖目标页，未声明 canonical 的页面也不会被收入', () => {
  assert.equal(sitemapPage('<link rel="canonical" href="https://example.test/new/"><meta name="robots" content="NOINDEX, follow">'), undefined)
  assert.equal(sitemapPage('<title>404</title>'), undefined)
})
