import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { existsSync, realpathSync } from 'node:fs'
import { readFile, realpath, stat } from 'node:fs/promises'
import path from 'node:path'
import { writeFileAtomic } from '../src/utils/write-file-atomic.mjs'

const ALLOWED_EXTS = new Set(['.md', '.mdx'])
const ALLOWED_LOCALES = new Set(['zh-CN', 'en'])
const MAX_BODY_BYTES = 2 * 1024 * 1024
const LOOPBACK_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

function isLoopbackRequest(req) {
  const remote = req.socket?.remoteAddress ?? ''
  if (!LOOPBACK_IPS.has(remote))
    return false

  const hostHeader = req.headers.host ?? ''
  const hostName = hostHeader.startsWith('[')
    ? hostHeader.slice(0, hostHeader.indexOf(']') + 1)
    : hostHeader.split(':')[0]
  if (!LOOPBACK_HOSTS.has(hostName))
    return false

  const originHeader = req.headers.origin
  if (originHeader) {
    try {
      const originUrl = new URL(originHeader)
      if (!LOOPBACK_HOSTS.has(originUrl.hostname))
        return false
    }
    catch {
      return false
    }
  }

  return true
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0

    req.on('data', (chunk) => {
      if (size > MAX_BODY_BYTES)
        return
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        chunks.length = 0
        reject(Object.assign(new Error('请求内容超过 2 MiB'), { status: 413 }))
        return
      }
      chunks.push(chunk)
    })

    req.on('end', () => {
      if (size > MAX_BODY_BYTES)
        return
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        const body = JSON.parse(raw || '{}')
        if (!body || typeof body !== 'object' || Array.isArray(body))
          throw new Error('Expected an object')
        resolve(body)
      }
      catch {
        reject(Object.assign(new Error('请求正文必须是 JSON 对象'), { status: 400 }))
      }
    })

    req.on('error', reject)
  })
}

async function resolveEditableContentFile(workspaceRoot, relativePath) {
  if (typeof relativePath !== 'string' || !relativePath.trim())
    return null

  const roots = ['src/content/blog', 'src/content/pages'].map(root => path.join(workspaceRoot, root) + path.sep)
  const isEditable = file => roots.some(root => file.startsWith(root)) && ALLOWED_EXTS.has(path.extname(file))
  const requested = path.resolve(workspaceRoot, relativePath.replaceAll('\\', '/').replace(/^\/+/, ''))
  if (!isEditable(requested))
    return null

  try {
    const resolved = await realpath(requested)
    if (!isEditable(resolved))
      return null
    const info = await stat(resolved)
    if (!info.isFile())
      return null
    return { resolved, relative: path.relative(workspaceRoot, requested).replaceAll('\\', '/') }
  }
  catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR')
      return null
    throw error
  }
}

async function handleMediaNoteSave(body, res, mediaNotesFile) {
  const { id, locale = 'zh-CN', note, rating, status } = body

  if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id))
    return sendJson(res, 400, { ok: false, error: '无效的作品 ID' })

  if (typeof locale !== 'string' || !ALLOWED_LOCALES.has(locale))
    return sendJson(res, 400, { ok: false, error: '无效的语言标识' })

  if (note !== undefined && typeof note !== 'string')
    return sendJson(res, 400, { ok: false, error: '短评内容必须是字符串' })

  if (status !== undefined && typeof status !== 'string')
    return sendJson(res, 400, { ok: false, error: '状态标签必须是字符串' })

  let normalizedRating
  if (rating !== undefined && rating !== null && rating !== '') {
    const parsed = Number(rating)
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 5)
      return sendJson(res, 400, { ok: false, error: '评分必须在 0 到 5 之间' })
    normalizedRating = Math.round(parsed * 2) / 2
  }

  let data = {}
  if (existsSync(mediaNotesFile)) {
    const raw = await readFile(mediaNotesFile, 'utf8')
    data = raw.trim() ? JSON.parse(raw) : {}
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw new Error('媒体短评文件必须包含一个 JSON 对象')
  }

  const current = typeof data[id] === 'object' && data[id] !== null ? { ...data[id] } : {}

  if (note !== undefined) {
    const trimmedNote = note.trim()
    const nextNotes = { ...(current.note ?? {}) }
    if (trimmedNote)
      nextNotes[locale] = trimmedNote
    else
      delete nextNotes[locale]

    if (Object.keys(nextNotes).length > 0)
      current.note = nextNotes
    else
      delete current.note
  }

  if (status !== undefined) {
    const trimmedStatus = status.trim()
    const nextStatuses = { ...(current.status ?? {}) }
    if (trimmedStatus)
      nextStatuses[locale] = trimmedStatus
    else
      delete nextStatuses[locale]

    if (Object.keys(nextStatuses).length > 0)
      current.status = nextStatuses
    else
      delete current.status
  }

  if (normalizedRating !== undefined)
    current.rating = normalizedRating

  if (Object.keys(current).length > 0)
    data[id] = current
  else
    delete data[id]

  await writeFileAtomic(mediaNotesFile, `${JSON.stringify(data, null, 2)}\n`)
  return sendJson(res, 200, {
    ok: true,
    file: 'src/data/media-notes.json',
    entry: data[id] ?? null,
  })
}

function revisionOf(content) {
  return createHash('sha256').update(content).digest('hex')
}

async function handleContentSourceGet(requestUrl, res, workspaceRoot) {
  const url = new URL(requestUrl, 'http://localhost')
  const fileParam = url.searchParams.get('file')
  const target = await resolveEditableContentFile(workspaceRoot, fileParam)
  if (!target)
    return sendJson(res, 404, { ok: false, error: '未找到允许编辑的源文件' })

  const content = await readFile(target.resolved, 'utf8')
  return sendJson(res, 200, { ok: true, file: target.relative, content, revision: revisionOf(content) })
}

async function handleContentSourceSave(body, res, workspaceRoot) {
  const target = await resolveEditableContentFile(workspaceRoot, body.file)
  if (!target)
    return sendJson(res, 400, { ok: false, error: '无效或不允许编辑的源文件路径' })

  if (typeof body.content !== 'string')
    return sendJson(res, 400, { ok: false, error: '文件内容必须是字符串' })

  const current = await readFile(target.resolved, 'utf8')
  const revision = revisionOf(current)
  if (current !== body.content) {
    if (body.revision !== undefined && body.revision !== revision) {
      return sendJson(res, 409, {
        ok: false,
        error: '源文件已修改',
        content: current,
        revision,
      })
    }
    await writeFileAtomic(target.resolved, body.content)
  }
  return sendJson(res, 200, {
    ok: true,
    file: target.relative,
    bytes: Buffer.byteLength(body.content, 'utf8'),
    revision: current === body.content ? revision : revisionOf(body.content),
  })
}

export function devEditorPlugin() {
  return {
    name: 'dev-source-editor',
    apply: 'serve',
    configureServer(server) {
      const workspaceRoot = realpathSync(server.config.root)
      const mediaNotesFile = path.join(workspaceRoot, 'src/data/media-notes.json')
      // 同一开发服务的写入串行执行“读取、检查、替换”；失败不阻塞下一次保存。
      let pending = Promise.resolve()
      function enqueue(save) {
        const result = pending.then(save)
        pending = result.catch(() => {})
        return result
      }

      server.middlewares.use(async (req, res, next) => {
        const requestUrl = req.url ?? ''
        if (!requestUrl.startsWith('/__dev/'))
          return next()

        if (!isLoopbackRequest(req))
          return sendJson(res, 403, { ok: false, error: '仅允许本机开发访问' })

        const pathname = requestUrl.split('?')[0]
        try {
          if (pathname === '/__dev/media-note' && req.method === 'POST') {
            const body = await readJsonBody(req)
            return await enqueue(() => handleMediaNoteSave(body, res, mediaNotesFile))
          }

          if (pathname === '/__dev/content-source' && req.method === 'GET')
            return await handleContentSourceGet(requestUrl, res, workspaceRoot)

          if (pathname === '/__dev/content-source' && req.method === 'POST') {
            const body = await readJsonBody(req)
            return await enqueue(() => handleContentSourceSave(body, res, workspaceRoot))
          }

          return sendJson(res, 405, { ok: false, error: '不支持的请求方法' })
        }
        catch (error) {
          const message = error instanceof Error ? error.message : '写入源文件失败'
          return sendJson(res, error.status ?? 500, { ok: false, error: message })
        }
      })
    },
  }
}
