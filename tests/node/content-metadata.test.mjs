import assert from 'node:assert/strict'
import test from 'node:test'
import { getContentSlug, getPostExcerpt, getPostMetaDescription, getRouteParameter, indexTranslations } from '../../src/publishing/metadata.ts'

test('文件路径作为集合 ID，原有 permalink 优先级和 Astro 文件名规则不变', () => {
  const entry = { id: 'en/guides/My_API (v2).MD.mdx', data: { lang: 'en' } }
  assert.equal(getContentSlug(entry), 'my_api-v2md')
  assert.equal(getContentSlug({ ...entry, id: 'en/中文 教程/index.md' }), '中文-教程')
  assert.equal(getContentSlug({ ...entry, id: 'index.md' }), 'index')
  assert.equal(getContentSlug({ ...entry, data: { ...entry.data, slug: 'legacy' } }), 'legacy')
  assert.equal(getContentSlug({ ...entry, data: { ...entry.data, slug: 'legacy', route: 'preferred' } }), 'preferred')
})

test('按译文标识双向关联，识别不同路径的译文与同路径的不同作品', () => {
  const china = { id: 'zh-file.md', data: { lang: 'zh-CN', route: 'zh-url', translationKey: 'shared' } }
  const english = { id: 'en/en-file.md', data: { lang: 'en', route: 'en-url', translationKey: 'shared' } }
  const unrelated = { id: 'en/other.md', data: { lang: 'en', route: 'zh-url', translationKey: 'other' } }
  const find = indexTranslations([china, english, unrelated])
  assert.equal(find(china, 'en'), english)
  assert.equal(find(english, 'zh-CN'), china)
  assert.equal(find(unrelated, 'zh-CN'), null)
  assert.throws(() => indexTranslations([china, { ...china, id: 'another.md' }]), /zh-file\.md、another\.md/)
})

test('双语同名 legacy slug 使用两个文件 ID，缺省的译文标识仍能配对', () => {
  const zh = { id: 'source.mdx', data: { lang: 'zh-CN', slug: 'old-url' } }
  const en = { id: 'en/source.mdx', data: { lang: 'en', slug: 'old-url' } }
  const find = indexTranslations([zh, en])
  assert.equal(getContentSlug(zh), getContentSlug(en))
  assert.equal(find(zh, 'en'), en)
  assert.equal(find(en, 'zh-CN'), zh)
})

test('导读与订阅的摘要优先使用作者摘录，也能显示唯一的 SEO 描述', () => {
  const seo = { description: '搜索摘要' }
  assert.equal(getPostExcerpt({ excerpt: ' 作者摘录 ', description: '说明', seo }), '作者摘录')
  assert.equal(getPostExcerpt({ excerpt: '  ', description: '说明', seo }), '说明')
  assert.equal(getPostExcerpt({ excerpt: '', seo }), '搜索摘要')
  assert.equal(getPostExcerpt({}), undefined)
  assert.equal(getPostMetaDescription({ seo, excerpt: '作者摘录' }), '搜索摘要')
  assert.equal(getPostMetaDescription({ excerpt: '', description: '正文简介' }), '正文简介')
  assert.equal(getPostMetaDescription({ seo: { description: '     ' } }), undefined)
})

test('保留普通 Unicode 与空格和独立页嵌套路由，无法正确发布的路径指出源文件', () => {
  const entry = { id: 'en/example.md', data: { lang: 'en', route: '入门 指南' } }
  assert.equal(getRouteParameter(entry, 'blog'), '入门 指南')
  const withRoute = route => ({ ...entry, data: { ...entry.data, route } })
  assert.equal(getRouteParameter(withRoute('docs/开发 指南'), 'pages'), 'docs/开发 指南')
  assert.equal(getRouteParameter(withRoute('cafe\u0301'), 'blog'), 'café')
  for (const route of ['docs/one', 'c#guide', 'query?one', 'foo%20bar', 'windows\\path', 'a\nb', '..', '/empty']) {
    assert.throws(() => getRouteParameter(withRoute(route), 'blog'), /en\/example\.md/)
  }
  for (const route of ['en/duplicate', 'docs//empty', 'docs/../escape']) {
    assert.throws(() => getRouteParameter(withRoute(route), 'pages'), /en\/example\.md/)
  }
})

test('英文目录的稿件不能因遗漏语言声明进入中文路由和索引', () => {
  const source = { id: 'en/essay.md', data: { lang: 'zh-CN', route: 'essay' } }
  assert.throws(() => getRouteParameter(source, 'blog'), /en\/essay\.md.*lang: en/)
})

test('空白译文标识回退到公开路径，不将无关稿件误认作译文', () => {
  const zh = { id: 'a.md', data: { lang: 'zh-CN', route: 'original', translationKey: '' } }
  const unrelated = { id: 'en/b.md', data: { lang: 'en', route: 'other', translationKey: '' } }
  const translated = { id: 'en/c.md', data: { lang: 'en', route: 'original', translationKey: '  ' } }
  const find = indexTranslations([zh, unrelated, translated])
  assert.equal(find(zh, 'en'), translated)
  assert.equal(find(unrelated, 'zh-CN'), null)
})
