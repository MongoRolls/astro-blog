import { Buffer } from 'node:buffer'
import http from 'node:http'
import https from 'node:https'
import { parse } from 'parse5'
import { useAgent } from 'request-filtering-agent'
import sharp from 'sharp'
import { citationSummary } from './citation-card.mjs'

// 所有跳转及 CDN 图片都走相同的连接级公网地址检查。
async function readResource(url, maxBytes, accept, signal, redirects = 0) {
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port)
    throw new Error('只读取标准端口上的公开网页和图片')
  const transport = url.protocol === 'https:' ? https : http
  const response = await new Promise((resolve, reject) => {
    const request = transport.get(url, {
      agent: useAgent(url.href),
      headers: { 'Accept': accept, 'Accept-Encoding': 'identity', 'User-Agent': 'AstroBlog-LinkPreview/1.0' },
      signal,
    }, resolve)
    request.on('error', reject)
  })
  try {
    if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location && redirects < 4)
      return readResource(new URL(response.headers.location, url), maxBytes, accept, signal, redirects + 1)
    if (response.statusCode !== 200)
      throw new Error(`HTTP ${response.statusCode}`)
    if (Number(response.headers['content-length']) > maxBytes)
      throw new Error('资源超过大小限制')
    const chunks = []
    let length = 0
    for await (const chunk of response) {
      length += chunk.length
      if (length > maxBytes)
        throw new Error('资源超过大小限制')
      chunks.push(chunk)
    }
    return { data: Buffer.concat(chunks), url }
  }
  finally {
    response.destroy()
  }
}

export async function fetchLinkPage(url, signal) {
  const page = await readResource(url, 3_000_000, 'text/html', signal)
  const document = parse(page.data.toString('utf8'))
  const root = document.childNodes.find(node => node.tagName === 'html')
  const head = root?.childNodes.find(node => node.tagName === 'head')
  const fields = new Map()
  let pageTitle = ''
  for (const node of head?.childNodes ?? []) {
    if (node.tagName === 'title')
      pageTitle ||= node.childNodes.map(child => child.value ?? '').join('')
    if (node.tagName !== 'meta')
      continue
    const attrs = Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]))
    const key = (attrs.property || attrs.name)?.trim().toLowerCase()
    const value = attrs.content?.replace(/\s+/gu, ' ').trim()
    if (key && value && !fields.has(key))
      fields.set(key, value)
  }
  const title = (fields.get('og:title') || fields.get('twitter:title') || pageTitle).replace(/\s+/gu, ' ').trim().slice(0, 180)
  const summary = citationSummary(title, fields.get('og:description'), fields.get('twitter:description'), fields.get('description'))
  const raw = fields.get('og:image:secure_url') || fields.get('og:image') || fields.get('og:image:url') || fields.get('twitter:image') || fields.get('twitter:image:src')
  const imageUrl = raw && URL.canParse(raw, page.url) ? new URL(raw, page.url).href : undefined
  return { title: title || undefined, summary, imageUrl }
}

export async function fetchThumbnail(source, signal) {
  const { data } = await readResource(new URL(source), 6_000_000, 'image/*', signal)
  const photo = sharp(data, { limitInputPixels: 32_000_000 })
  const { format } = await photo.metadata()
  if (!['jpeg', 'png', 'webp', 'avif', 'heif', 'gif'].includes(format))
    return
  return photo.rotate().resize({ width: 736, height: 416, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
}

export async function fetchLinkImage(url) {
  const signal = AbortSignal.timeout(8000)
  const { imageUrl } = await fetchLinkPage(url, signal)
  if (imageUrl)
    return fetchThumbnail(imageUrl, signal)
}
