/**
 * 把本地暂存图片上传到 OSS：
 *   blog/{文章 id 或分类}/{文件名}
 *
 * 密钥写入根目录 .env 后：pnpm oss:sync:dry / pnpm oss:sync
 */
import { createHmac } from 'node:crypto'
import { readdir, readFile, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const { values: { 'dry-run': dryRun, force, help, only } } = parseArgs({
  options: {
    'dry-run': { type: 'boolean' },
    'force': { type: 'boolean' },
    'help': { type: 'boolean', short: 'h' },
    'only': { type: 'string', multiple: true },
  },
})
if (help) {
  console.log('用法：pnpm oss:sync [--dry-run] [--force] [--only <仓库相对文件路径>]；--only 可重复，默认仅上传缺失的对象。')
  process.exit(0)
}

const MIME_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}

try {
  process.loadEnvFile(path.join(rootDirectory, '.env'))
}
catch (error) {
  if (error.code !== 'ENOENT')
    throw error
}

const accessKeyId = process.env.OSS_ACCESS_KEY_ID
const accessKeySecret = process.env.OSS_ACCESS_KEY_SECRET
const bucket = process.env.OSS_BUCKET || 'mongorolls-images'
const region = process.env.OSS_REGION || 'oss-cn-shenzhen'
const projectPrefix = trimSlashes(process.env.OSS_PREFIX || 'blog')
const publicBase = `https://${bucket}.${region}.aliyuncs.com`

await main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})

async function main() {
  if (!projectPrefix.trim() || projectPrefix.split('/').some(segment => segment === '.' || segment === '..'))
    throw new Error('OSS_PREFIX 需要明确的对象目录，例如 blog')
  const uploads = await selectUploads(await collectLocalUploads())
  const sources = new Map()
  for (const { filePath, key } of uploads) {
    const relative = path.relative(rootDirectory, filePath)
    if (sources.has(key))
      throw new Error(`OSS 目标冲突：${sources.get(key)} 和 ${relative} 都映射为 ${key}`)
    sources.set(key, relative)
  }

  console.log(`目标前缀 ${publicBase}/${projectPrefix}/`)
  if (dryRun) {
    console.log('dry-run 计划地址：')
    for (const [key, relative] of sources)
      console.log(`  ${relative} → ${objectUrl(key)}`)
    console.log(`计划 ${uploads.length}，实际上传 0`)
    return
  }

  requiredEnv('OSS_ACCESS_KEY_ID', accessKeyId)
  requiredEnv('OSS_ACCESS_KEY_SECRET', accessKeySecret)
  const stats = { uploaded: 0, skipped: 0, failed: 0 }
  for (const { key, filePath, contentType } of uploads) {
    try {
      const state = await putObject(key, filePath, contentType)
      stats[state]++
      console.log(`  ${state === 'skipped' ? '已存在，跳过' : '已上传并校验'} ${objectUrl(key)}`)
    }
    catch (error) {
      stats.failed++
      console.error(`  失败 ${key}：${error.message}`)
    }
  }
  console.log(`完成：上传 ${stats.uploaded}，跳过 ${stats.skipped}，失败 ${stats.failed}`)
  if (stats.failed > 0)
    process.exitCode = 1
}

async function selectUploads(uploads) {
  if (!only?.length)
    return uploads
  const paths = new Set(uploads.map(item => item.filePath))
  const selected = new Set()
  for (const file of only) {
    let target = path.resolve(rootDirectory, file)
    if (!paths.has(target)) {
      // 文件系统决定大小写和 Unicode 组合形式，OSS key 保留目录项的原始拼写。
      try {
        target = await realpath(target)
      }
      catch (error) {
        if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR')
          throw error
      }
    }
    if (!paths.has(target))
      throw new Error(`--only 未匹配到可同步文件：${file || '(空)'}`)
    selected.add(target)
  }
  return uploads.filter(({ filePath }) => selected.has(filePath))
}

async function collectLocalUploads() {
  return [
    ...await collectDirectoryUploads(path.join(rootDirectory, 'public/about'), ['about']),
    ...await collectDirectoryUploads(path.join(rootDirectory, 'public/cover-images'), ['cover-images']),
    ...await collectDirectoryUploads(path.join(rootDirectory, 'public/friends'), ['friends']),
    ...await collectDirectoryUploads(path.join(rootDirectory, 'public/tech'), ['tech']),
    ...await collectFileUpload(path.join(rootDirectory, 'public/logo.png'), ['site', 'logo.png']),
    ...await collectFileUpload(path.join(rootDirectory, 'public/favicon.ico'), ['site', 'favicon.ico']),
    ...await collectFileUpload(path.join(rootDirectory, 'src/assets/blog-cover.webp'), ['site', 'blog-cover.webp']),
    ...await collectLocalBlogUploads(),
  ]
}

async function collectLocalBlogUploads() {
  const blogRoot = path.join(rootDirectory, 'public/blog')
  const entries = await directoryEntries(blogRoot)
  const uploads = []
  for (const entry of entries) {
    if (!entry.isDirectory())
      continue
    uploads.push(...await collectDirectoryUploads(path.join(blogRoot, entry.name), [entry.name]))
  }
  return uploads
}

async function directoryEntries(directory) {
  try {
    return await readdir(directory, { withFileTypes: true })
  }
  catch (error) {
    if (error.code === 'ENOENT')
      return []
    throw error
  }
}

async function collectDirectoryUploads(directory, keySegments) {
  const entries = await directoryEntries(directory)
  const uploads = []
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith('.'))
      continue
    const filePath = path.join(directory, entry.name)
    const ext = path.extname(entry.name).toLowerCase()
    if (!MIME_TYPES[ext])
      continue
    uploads.push({
      filePath,
      key: joinKey(projectPrefix, ...keySegments, sanitizeFileName(entry.name)),
      contentType: MIME_TYPES[ext],
    })
  }
  return uploads
}

async function collectFileUpload(filePath, keySegments) {
  try {
    if (!(await stat(filePath)).isFile())
      throw new Error(`需要普通文件：${filePath}`)
  }
  catch (error) {
    if (error.code === 'ENOENT')
      return []
    throw error
  }
  const ext = path.extname(filePath).toLowerCase()
  return [{
    filePath,
    key: joinKey(projectPrefix, ...keySegments),
    contentType: MIME_TYPES[ext] || 'application/octet-stream',
  }]
}

async function putObject(key, filePath, contentType) {
  if (!force && await headObject(key))
    return 'skipped'

  const body = await readFile(filePath)
  // 历史友链头像保留 .png 地址，部分文件的实际编码是 JPEG。
  const isJpeg = body[0] === 0xFF && body[1] === 0xD8 && body[2] === 0xFF
  const response = await ossRequest({
    method: 'PUT',
    key,
    contentType: isJpeg ? 'image/jpeg' : contentType,
    body,
    headers: {
      'x-oss-object-acl': 'public-read',
      ...(!force && { 'x-oss-forbid-overwrite': 'true' }),
    },
  })
  if (!response.ok) {
    const code = (await response.text()).match(/<Code>([^<>]+)<\/Code>/)?.[1]
    if (!force && response.status === 409 && code === 'FileAlreadyExists' && await headObject(key))
      return 'skipped'
    throw ossHttpError('PUT', response, code)
  }
  const head = await headObject(key)
  if (!head)
    throw new Error('PUT 成功后 HEAD 返回 404')
  const length = head.headers.get('content-length')
  if (length !== null && Number(length) !== body.length)
    throw new Error(`上传后大小不一致：本地 ${body.length} B，OSS ${length} B`)
  return 'uploaded'
}

async function headObject(key) {
  const response = await ossRequest({ method: 'HEAD', key })
  if (response.status === 404)
    return undefined
  if (response.status !== 200)
    throw ossHttpError('HEAD', response)
  return response
}

function ossHttpError(method, response, code) {
  const requestId = response.headers.get('x-oss-request-id')
  return new Error([`${method} ${response.status}`, code && `(${code})`, requestId && `RequestId=${requestId}`].filter(Boolean).join(' '))
}

async function ossRequest({ method, key, headers = {}, contentType = '', body }) {
  const date = new Date().toUTCString()
  const requestHeaders = {
    Date: date,
    ...headers,
  }
  if (contentType)
    requestHeaders['Content-Type'] = contentType

  const canonicalOssHeaders = Object.entries(requestHeaders)
    .filter(([name]) => name.toLowerCase().startsWith('x-oss-'))
    .map(([name, value]) => [name.toLowerCase(), String(value).trim()])
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, value]) => `${name}:${value}\n`)
    .join('')

  const resource = `/${bucket}/${key}`
  const stringToSign = `${method}\n\n${contentType}\n${date}\n${canonicalOssHeaders}${resource}`
  const signature = createHmac('sha1', accessKeySecret).update(stringToSign).digest('base64')
  requestHeaders.Authorization = `OSS ${accessKeyId}:${signature}`

  try {
    return await fetch(objectUrl(key), { method, headers: requestHeaders, body })
  }
  catch (error) {
    throw new Error(`${method} 请求失败：${error.cause?.code || error.message}`, { cause: error })
  }
}

function objectUrl(key) {
  return `${publicBase}/${encodePath(key)}`
}

function encodePath(key) {
  return key.split('/').map(encodeURIComponent).join('/')
}

function joinKey(...segments) {
  return segments.map(trimSlashes).filter(Boolean).join('/')
}

function trimSlashes(value) {
  return String(value).replace(/^\/+|\/+$/g, '')
}

function sanitizeFileName(name) {
  return name.replace(/\s+/g, '-')
}

function requiredEnv(name, value) {
  if (value)
    return value
  throw new Error(`${name} 未设置。按 .env.example 配置本地 .env 或环境变量`)
}
