import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { EventEmitter } from 'node:events'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import https from 'node:https'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
// eslint-disable-next-line test/no-import-node-test -- 复用 Node 内置测试运行器，无需额外依赖。
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { automaticLinkPreview } from '../src/utils/automatic-link-image.mjs'
import { citationImageLayout, citationSummary, placeCitation } from '../src/utils/citation-card.mjs'
import { linkImageFilename } from '../src/utils/link-image-filename.mjs'

test('引用图按宽高比分为横幅和缩略图', () => {
  assert.equal(citationImageLayout(736, 368), 'banner')
  assert.equal(citationImageLayout(96, 96), 'thumbnail')
  assert.equal(citationImageLayout(64, 120), 'thumbnail')
  assert.equal(citationImageLayout(), 'thumbnail')
})

test('引用卡在窄视口内左右避让，上下翻转并限制可用高度', () => {
  const viewport = { left: 10, top: 20, width: 320, height: 500 }
  const size = { width: 300, height: 220 }
  const rect = { left: 285, right: 320, top: 408, bottom: 430 }
  assert.deepEqual(placeCitation(rect, size, viewport), { left: 22, top: 188, maxHeight: 380 })
  assert.deepEqual(placeCitation({ ...rect, left: 10, top: 32, bottom: 54 }, size, viewport), { left: 18, top: 54, maxHeight: 458 })
  const tight = placeCitation({ ...rect, top: 255, bottom: 295 }, { ...size, height: 400 }, viewport)
  assert.deepEqual(tight, { left: 22, top: 28, maxHeight: 227 })
  assert.equal(placeCitation({ ...rect, top: 530, bottom: 555 }, size, viewport), undefined)
})

test('未预置的新外链自动取图、跟随公开 CDN、跨语言复用并在无图时回退', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'article-link-image-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const cacheDir = pathToFileURL(`${root}/cache/`)
  const outDir = pathToFileURL(`${root}/dist/`)
  const options = { cacheDir, outDir, dev: false }
  const png = await sharp({ create: { width: 32, height: 16, channels: 3, background: 'blue' } }).png().toBuffer()
  const page = 'https://article.example/post'
  const cdn = 'https://media.example/card.png'
  const fetched = []
  t.mock.method(https, 'get', (url, request, send) => {
    fetched.push(url.href)
    assert.ok(request.agent)
    const reply = url.href === page
      ? { status: 200, body: '<head><meta content="/share.png" property="og:image"></head>' }
      : url.href === 'https://article.example/share.png'
        ? { status: 302, location: cdn }
        : url.href === cdn ? { status: 200, body: png } : { status: 200, body: '<head></head>' }
    const response = Object.assign(Readable.from([Buffer.from(reply.body ?? '')]), {
      headers: { location: reply.location },
      statusCode: reply.status,
    })
    queueMicrotask(() => send(response))
    return new EventEmitter()
  })

  const [preview, fragment] = await Promise.all([page, `${page}#details`].map(href => automaticLinkPreview(href, options)))
  assert.equal(preview, fragment)
  const image = preview.cover
  assert.deepEqual([image.width, image.height], [32, 16])
  assert.match(image.src, /^\/link-previews\/[a-f\d]+\.webp$/)
  const asset = await readFile(new URL(image.src.slice(1), outDir))
  assert.equal((await sharp(asset).metadata()).format, 'webp')
  assert.deepEqual(fetched, [page, 'https://article.example/share.png', cdn])

  const nextBuild = pathToFileURL(`${root}/next/`)
  assert.deepEqual(await automaticLinkPreview(page, { ...options, outDir: nextBuild }), preview)
  assert.deepEqual(await readFile(new URL(image.src.slice(1), nextBuild)), asset)
  assert.equal(fetched.length, 3)
  assert.equal(await automaticLinkPreview('https://article.example/no-image', options), undefined)
  assert.equal(await automaticLinkPreview('mailto:editor@example.org', options), undefined)
  assert.equal(fetched.length, 4)

  const invalid = 'https://article.example/unreadable'
  await writeFile(new URL(`link-previews/${linkImageFilename(invalid)}`, cacheDir), 'invalid cached image')
  assert.equal(await automaticLinkPreview(invalid, options), undefined)
})

test('摘要依次回退，忽略与标题仅大小写、空格、标点不同的内容', () => {
  assert.equal(citationSummary('Moonvy · PxEvapo', 'Ｍｏｏｎｖｙ  PXEVAPO！', '批量压缩图片。'), '批量压缩图片。')
  assert.equal(citationSummary('Notion', 'Notion', '...'), undefined)
  assert.equal(citationSummary('Title', '作者摘要', 'Publisher description'), '作者摘要')
})

test('元数据独立于缺图、坏图和固定封面，并复用旧缩略图缓存', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'citation-text-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const cacheDir = pathToFileURL(`${root}/cache/`)
  const options = { cacheDir, outDir: pathToFileURL(`${root}/dist/`), dev: false }
  const origin = 'https://publisher.example'
  const pages = {
    '/plain': '<title>Tools &amp; Tips</title><meta name="description" content="Useful &#x26; free">',
    '/broken': '<meta property="og:title" content="Release"><meta name="twitter:title" content="Other"><meta property="og:description" content="RELEASE!"><meta name="twitter:description" content="What changed"><meta property="og:image" content="/bad.png">',
    '/pinned': '<meta name="twitter:title" content="A real title"><meta property="og:image" content="/skip.png">',
    '/legacy': '<title>Legacy</title><meta property="og:image" content="/cached.png">',
    '/empty': '<title>Moonvy</title><meta name="description" content="MOONVY!">',
  }
  const fetched = []
  t.mock.method(https, 'get', (url, request, send) => {
    assert.ok(request.agent)
    fetched.push(url.pathname)
    const html = pages[url.pathname]
    const response = Object.assign(Readable.from([Buffer.from(html ? `<html><head>${html}</head></html>` : 'broken')]), {
      headers: {},
      statusCode: html || url.pathname === '/bad.png' ? 200 : 503,
    })
    queueMicrotask(() => send(response))
    return new EventEmitter()
  })
  const read = (pathname, extra = {}) => automaticLinkPreview(origin + pathname, { ...options, ...extra })
  assert.deepEqual(await read('/plain'), { title: 'Tools & Tips', summary: 'Useful & free', cover: undefined })
  assert.deepEqual(await read('/broken'), { title: 'Release', summary: 'What changed', cover: undefined })
  assert.equal((await read('/pinned', { includeImage: false })).title, 'A real title')
  assert.equal((await read('/empty')).summary, undefined)
  const legacy = await sharp({ create: { width: 48, height: 48, channels: 3, background: '#666' } }).webp().toBuffer()
  await writeFile(new URL(`link-previews/${linkImageFilename(`${origin}/legacy`)}`, cacheDir), legacy)
  const preview = await read('/legacy')
  assert.equal(preview.title, 'Legacy')
  assert.equal(preview.cover.width, 48)
  assert.deepEqual(fetched, ['/plain', '/broken', '/bad.png', '/pinned', '/empty', '/legacy'])
  assert.equal(await read('/unavailable'), undefined)
  const sidecar = pathname => new URL(`link-previews/${linkImageFilename(origin + pathname)}.json`, cacheDir)
  await assert.rejects(readFile(sidecar('/unavailable')), { code: 'ENOENT' })
  assert.equal(JSON.parse(await readFile(sidecar('/empty'), 'utf8')).title, 'Moonvy')
})
