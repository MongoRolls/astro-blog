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
import { automaticLinkImage } from '../src/utils/automatic-link-image.mjs'
import { citationImageLayout, placeCitation } from '../src/utils/citation-card.mjs'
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

  const [image, fragment] = await Promise.all([page, `${page}#details`].map(href => automaticLinkImage(href, options)))
  assert.equal(image, fragment)
  assert.deepEqual([image.width, image.height], [32, 16])
  assert.match(image.src, /^\/link-previews\/[a-f\d]+\.webp$/)
  const asset = await readFile(new URL(image.src.slice(1), outDir))
  assert.equal((await sharp(asset).metadata()).format, 'webp')
  assert.deepEqual(fetched, [page, 'https://article.example/share.png', cdn])

  const nextBuild = pathToFileURL(`${root}/next/`)
  assert.deepEqual(await automaticLinkImage(page, { ...options, outDir: nextBuild }), image)
  assert.deepEqual(await readFile(new URL(image.src.slice(1), nextBuild)), asset)
  assert.equal(fetched.length, 3)
  assert.equal(await automaticLinkImage('https://article.example/no-image', options), undefined)
  assert.equal(await automaticLinkImage('mailto:editor@example.org', options), undefined)
  assert.equal(fetched.length, 4)

  const invalid = 'https://article.example/unreadable'
  await writeFile(new URL(`link-previews/${linkImageFilename(invalid)}`, cacheDir), 'invalid cached image')
  assert.equal(await automaticLinkImage(invalid, options), undefined)
})
