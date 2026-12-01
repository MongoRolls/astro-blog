import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { fetchLinkPage, fetchThumbnail } from './fetch-link-image.mjs'
import { linkImageFilename } from './link-image-filename.mjs'

const week = 7 * 24 * 60 * 60 * 1000
const pending = new Map()
const pages = new Map()
const waiting = []
let working = 0

async function limited(work) {
  if (working < 6)
    working++
  else
    await new Promise(resolve => waiting.push(resolve))
  try {
    return await work()
  }
  finally {
    const next = waiting.shift()
    if (next)
      next()
    else
      working--
  }
}

async function cached(file) {
  try {
    const data = await readFile(file)
    return { data, fresh: Date.now() - (await stat(file)).mtimeMs < week }
  }
  catch (error) {
    if (error.code !== 'ENOENT')
      throw error
  }
}

async function save(file, data) {
  const temp = new URL(`${file.href}.${randomUUID()}.tmp`)
  try {
    await mkdir(new URL('.', file), { recursive: true })
    await writeFile(temp, data)
    await rename(temp, file)
  }
  finally {
    await rm(temp, { force: true })
  }
}

async function cachedPage(page, file, signal) {
  const entry = await cached(file)
  let previous
  if (entry) {
    try {
      previous = JSON.parse(entry.data.toString('utf8'))
    }
    catch {
      // 残缺的元数据会在本次构建重新读取。
    }
    if (previous && entry.fresh)
      return previous
  }
  let metadata
  try {
    metadata = await fetchLinkPage(page, signal)
  }
  catch {
    // 抓取失败保留旧记录。抓取成功但没有描述，则正常缓存该结果。
    return previous
  }
  await save(file, JSON.stringify(metadata))
  return metadata
}

async function localCover(file, metadata, signal, { dev, outDir }) {
  const previous = await cached(file)
  let image = previous?.data
  if (metadata && !metadata.imageUrl)
    return
  if (metadata?.imageUrl && !previous?.fresh) {
    const next = await fetchThumbnail(metadata.imageUrl, signal).catch(() => undefined)
    if (next) {
      await save(file, next)
      image = next
    }
  }
  if (!image)
    return
  const dimensions = await sharp(image).metadata().catch(() => undefined)
  if (!dimensions?.width || !dimensions.height)
    return
  const { width, height } = dimensions
  if (dev)
    return { src: `/@fs${file.pathname}`, width, height }

  const hash = createHash('sha256').update(image).digest('hex').slice(0, 20)
  const filename = `${hash}.webp`
  const directory = new URL('link-previews/', outDir)
  await mkdir(directory, { recursive: true })
  await writeFile(new URL(filename, directory), image)
  return { src: `/link-previews/${filename}`, width, height }
}

export async function automaticLinkPreview(url, { cacheDir, outDir, dev, includeImage = true }) {
  const page = new URL(url)
  page.hash = ''
  if (!['https:', 'http:'].includes(page.protocol) || page.username || page.password || page.port)
    return
  const file = new URL(`link-previews/${linkImageFilename(page)}`, cacheDir)
  const key = `${file.href}|${outDir}|${dev}|${includeImage}`
  const existing = pending.get(key)
  if (existing && existing.expires > Date.now())
    return existing.result

  const expires = Date.now() + (dev ? 10 * 60 * 1000 : Infinity)
  const result = limited(async () => {
    const signal = AbortSignal.timeout(8000)
    // 作者指定封面时只跳过图片，两种调用共享一次原页面请求。
    let pageEntry = pages.get(file.href)
    if (!pageEntry || pageEntry.expires <= Date.now()) {
      pageEntry = { expires, result: cachedPage(page, new URL(`${file.href}.json`), signal) }
      pages.set(file.href, pageEntry)
    }
    const metadata = await pageEntry.result
    const cover = includeImage ? await localCover(file, metadata, signal, { dev, outDir }) : undefined
    if (cover || metadata?.title || metadata?.summary)
      return { title: metadata?.title, summary: metadata?.summary, cover }
  })
  pending.set(key, { result, expires })
  return result
}
