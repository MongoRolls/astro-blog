import assert from 'node:assert/strict'
import { access, readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { parse, parseFragment } from 'parse5'

const distDirectory = path.resolve('dist')
const distOrigin = 'https://dist.invalid'
const referenceAttributes = new Set(['href', 'src', 'data-src'])
const maximumDistSize = 10 * 1024 * 1024
const requiredFiles = [
  'index.html',
  'about/index.html',
  'blog/index.html',
  'media/index.html',
  'friends/index.html',
  'post/index.html',
  'rss.xml',
  'sitemap-index.xml',
  'pagefind/pagefind.js',
  '404.html',
  'en/index.html',
  'en/about/index.html',
  'en/blog/index.html',
  'en/media/index.html',
  'en/friends/index.html',
  'en/blog/26-08-21-ai-text-watermarking/index.html',
  'en/post/index.html',
  'en/style/index.html',
  'en/rss.xml',
  'en/llms.txt',
  'en/search-index.json',
]

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(entries.map(async (entry) => {
    const entryPath = path.join(directory, entry.name)
    return entry.isDirectory() ? walk(entryPath) : [entryPath]
  }))
  return files.flat()
}

function* htmlReferences(node) {
  for (const { name, value } of node.attrs ?? []) {
    if (referenceAttributes.has(name) && value.trim())
      yield value
  }
  for (const child of node.content?.childNodes ?? node.childNodes ?? [])
    yield* htmlReferences(child)
}

function hasDistTarget(pathname, filePaths) {
  const relativePath = pathname.slice(1)
  const candidates = new Set([relativePath])
  try {
    candidates.add(decodeURIComponent(relativePath))
  }
  catch {
    // 保留包含字面百分号的原始路径。
  }

  return [...candidates].some((candidate) => {
    const target = path.join(distDirectory, candidate)
    return filePaths.has(target) || filePaths.has(path.join(target, 'index.html'))
  })
}

await Promise.all(requiredFiles.map(file => access(path.join(distDirectory, file))))

const files = await walk(distDirectory)
const filePaths = new Set(files)
const totalSize = (await Promise.all(files.map(async file => (await stat(file)).size)))
  .reduce((sum, size) => sum + size, 0)

if (totalSize > maximumDistSize) {
  throw new Error(`dist 体积 ${(totalSize / 1024 / 1024).toFixed(2)} MB，超过 10 MB 预算`)
}

const htmlFiles = files.filter(file => file.endsWith('.html'))
const missingReferences = new Set()
let thumbnailExample

for (const htmlFile of htmlFiles) {
  const html = await readFile(htmlFile, 'utf8')
  if (!thumbnailExample) {
    const thumbnail = html.match(/<img\s[^>]*data-cover="([^"]+)"[^>]*data-layout="thumbnail"/)
    if (thumbnail)
      thumbnailExample = `${path.relative(distDirectory, htmlFile)} → ${thumbnail[1]}`
  }
  const relativeFile = path.relative(distDirectory, htmlFile)
  const pagePath = relativeFile.split(path.sep).map(encodeURIComponent).join('/')
  const pageUrl = new URL(`/${pagePath.replace(/(^|\/)index\.html$/, '$1')}`, distOrigin)
  for (const reference of htmlReferences(parse(html, { scriptingEnabled: false }))) {
    // 用占位来源解析相对路径，不发出网络请求。
    const url = URL.parse(reference, pageUrl)
    if (url?.origin === distOrigin && !hasDistTarget(url.pathname, filePaths))
      missingReferences.add(`${relativeFile} -> ${reference}`)
  }
}

if (missingReferences.size > 0) {
  throw new Error(`发现失效的站内链接或资源：\n${[...missingReferences].join('\n')}`)
}

const [
  chineseHome,
  englishHome,
  chineseBlog,
  chinesePostList,
  chineseAbout,
  chineseFriends,
  englishFriends,
  chinesePost,
  englishPost,
  chineseSearch,
  englishSearch,
  chineseRss,
  englishRss,
] = await Promise.all([
  readFile(path.join(distDirectory, 'index.html'), 'utf8'),
  readFile(path.join(distDirectory, 'en/index.html'), 'utf8'),
  readFile(path.join(distDirectory, 'blog/index.html'), 'utf8'),
  readFile(path.join(distDirectory, 'post/index.html'), 'utf8'),
  readFile(path.join(distDirectory, 'about/index.html'), 'utf8'),
  readFile(path.join(distDirectory, 'friends/index.html'), 'utf8'),
  readFile(path.join(distDirectory, 'en/friends/index.html'), 'utf8'),
  readFile(path.join(distDirectory, 'blog/26-08-21-ai-text-watermarking/index.html'), 'utf8'),
  readFile(path.join(distDirectory, 'en/blog/26-08-21-ai-text-watermarking/index.html'), 'utf8'),
  readFile(path.join(distDirectory, 'search-index.json'), 'utf8').then(JSON.parse),
  readFile(path.join(distDirectory, 'en/search-index.json'), 'utf8').then(JSON.parse),
  readFile(path.join(distDirectory, 'rss.xml'), 'utf8'),
  readFile(path.join(distDirectory, 'en/rss.xml'), 'utf8'),
])

assert.match(chineseHome, /<html lang="zh-CN"/)
assert.match(englishHome, /<html lang="en"/)
assert.match(chineseHome, /hreflang="en" href="https:\/\/mongorolls\.cn\/en\/"/)
assert.match(englishHome, /hreflang="zh-CN" href="https:\/\/mongorolls\.cn\/"/)
assert.match(chinesePost, /hreflang="en" href="https:\/\/mongorolls\.cn\/en\/blog\/26-08-21-ai-text-watermarking\/"/)
assert.match(englishPost, /hreflang="zh-CN" href="https:\/\/mongorolls\.cn\/blog\/26-08-21-ai-text-watermarking\/"/)
for (const prefix of ['', 'en/']) {
  const pathName = `${prefix}blog/26-08-13-ai-tools/index.html`
  const html = await readFile(path.join(distDirectory, pathName), 'utf8')
  const target = `/${prefix}blog/26-08-17-hermes`
  assert.ok(html.includes(`href="${target}"`), `${pathName} 正文中的相对链接应可直接跳转`)
  const targetCover = [...html.matchAll(/<img\b[^>]*>/g)].find(([img]) => img.includes(`data-cover="${target}/"`))?.[0]
  assert.ok(targetCover, `${pathName} 应包含目标文章的已配置封面`)
  assert.match(targetCover, /\sdata-src="[^"]+"/, '首次打开引用卡时仍应能加载封面')
  assert.doesNotMatch(targetCover, /\ssrc=/, '首次打开前不应加载站内文章的引用封面')
  const repoCover = html.match(/<img\s[^>]*data-cover="https:\/\/github\.com\/openai\/codex"[^>]*>/)?.[0]
  assert.ok(repoCover, `${pathName} 应包含 Codex 官方分享图`)
  assert.match(repoCover, /data-src="\/_astro\/[^"]+\.webp"/, '外链缩略图应随站点静态发布')
  assert.doesNotMatch(repoCover, /\ssrc=/, '首次悬停前无需加载本站缩略图')
  assert.match(repoCover, /data-ratio="2"/)
  assert.match(repoCover, /data-layout="banner"/, '构建时应已确定 GitHub 分享图的宽幅布局')
  assert.match(html, /class="citation-open"[^>]*>(?:打开|Open)/)
  assert.match(html, /class="citation-media" aria-hidden="true"/)
  assert.match(html, /<article-link-previews\b/)
  assert.match(html, /role="region" popover="manual" data-pagefind-ignore/)
}

// 实际工具清单的构建记录能区分原站提供的文字和页面内的回退文案。
const toolsHtml = await readFile(path.join(distDirectory, 'blog/26-01-30-share/index.html'), 'utf8')
const tag = toolsHtml.match(/<div\s[^>]*data-previews="[^"]*"[^>]*>/)?.[0]
assert.ok(tag)
const attributes = parseFragment(tag).childNodes[0].attrs
const details = JSON.parse(attributes.find(attr => attr.name === 'data-previews').value)
for (const url of ['https://www.canva.cn/', 'https://www.notion.so/', 'https://undraw.co/', 'https://zxuqian.cn/', 'https://moonvy.com/apps/PxEvapo/']) {
  assert.ok(toolsHtml.includes(`href="${url}"`))
  const image = [...toolsHtml.matchAll(/<img\b[^>]*>/g)].find(([img]) => img.includes(`data-cover="${url}"`))?.[0]
  const layout = image?.match(/data-layout="([^"]+)"/)?.[1] ?? 'text'
  const remote = details[url]
  if (url === 'https://www.canva.cn/') {
    assert.equal(layout, 'banner')
    assert.equal(remote?.title, 'Canva 可画')
    assert.ok(remote?.summary)
  }
  console.log(`Citation ${new URL(url).hostname}: ${layout}; title=${Boolean(remote?.title)}, publisher description=${Boolean(remote?.sourceSummary)}`)
}

assert.match(chinesePost, /class="toc"/)
assert.match(englishPost, /class="toc"/)
for (const [label, html] of [
  ['index.html', chineseHome],
  ['en/index.html', englishHome],
  ['blog/index.html', chineseBlog],
  ['post/index.html', chinesePostList],
  ['about/index.html', chineseAbout],
  ['friends/index.html', chineseFriends],
  ['en/friends/index.html', englishFriends],
]) {
  assert.doesNotMatch(html, /<article-link-previews\b/, `非文章页面 ${label} 不应渲染链接预览`)
  assert.doesNotMatch(html, /class="toc"/, `非文章页面 ${label} 不应渲染文章目录`)
}
assert.ok(chineseSearch.every(item => !item.url.startsWith('/en/')), '中文搜索索引混入英文 URL')
assert.ok(englishSearch.length > 0 && englishSearch.every(item => item.url.startsWith('/en/')), '英文搜索索引缺失或混入中文 URL')
for (const [feed, locale, homePath] of [
  [chineseRss, 'zh-CN', '/'],
  [englishRss, 'en', '/en/'],
]) {
  const [channel, ...items] = feed.split('<item>')
  assert.ok(channel.includes('xmlns:dc="http://purl.org/dc/elements/1.1/"'), `${locale} RSS 缺少 Dublin Core 命名空间`)
  assert.doesNotMatch(feed, /<author>/, `${locale} RSS 不应将作者显示名写入邮箱字段`)
  assert.ok(channel.includes(`<language>${locale}</language>`))
  assert.ok(channel.includes(`<link>https://mongorolls.cn${homePath}</link>`), `${locale} RSS 频道应指向同语言首页`)
  assert.ok(items.length > 0, `${locale} RSS 未包含文章`)
  for (const item of items) {
    const url = item.match(/<link>([^<]+)<\/link>/)?.[1]
    assert.ok(url?.startsWith(`https://mongorolls.cn${homePath}blog/`), `${locale} RSS 混入其他语言的文章链接`)
    assert.ok(item.includes(`<guid isPermaLink="true">${url}</guid>`))
    assert.match(item, /<dc:creator>[^<]+<\/dc:creator>/, `${locale} RSS 文章缺少署名`)
  }
}

const autoImages = files.filter(file => path.dirname(file) === path.join(distDirectory, 'link-previews') && file.endsWith('.webp'))
if (thumbnailExample)
  console.log(`Compact citation example: ${thumbnailExample}`)
console.log(`Automatic link preview images: ${autoImages.length}`)
console.log(`Smoke check passed: ${htmlFiles.length} HTML files, ${(totalSize / 1024 / 1024).toFixed(2)} MB`)
