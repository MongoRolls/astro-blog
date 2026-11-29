import { Buffer } from 'node:buffer'
import { existsSync } from 'node:fs'
import { readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

const workspaceRoot = path.resolve('.')
const mediaNotesFile = path.resolve(workspaceRoot, 'src/data/media-notes.json')
const allowedContentRoots = [
  path.resolve(workspaceRoot, 'src/content/blog'),
  path.resolve(workspaceRoot, 'src/content/pages'),
]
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
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw ? JSON.parse(raw) : {})
      }
      catch {
        reject(new Error('Invalid JSON body'))
      }
    })

    req.on('error', reject)
  })
}

async function resolveEditableContentFile(relativePath) {
  if (typeof relativePath !== 'string' || !relativePath.trim())
    return null

  const normalized = relativePath.replaceAll('\\', '/').replace(/^\/+/, '')
  const resolved = path.resolve(workspaceRoot, normalized)
  const insideAllowedRoot = allowedContentRoots.some(root =>
    resolved.startsWith(`${root}${path.sep}`),
  )
  if (!insideAllowedRoot || !ALLOWED_EXTS.has(path.extname(resolved)))
    return null
  if (!existsSync(resolved))
    return null

  const fileStat = await stat(resolved)
  if (!fileStat.isFile())
    return null

  return {
    resolved,
    relative: path.relative(workspaceRoot, resolved).replaceAll('\\', '/'),
  }
}

async function handleMediaNoteSave(req, res) {
  const body = await readJsonBody(req)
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

  await writeFile(mediaNotesFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  return sendJson(res, 200, {
    ok: true,
    file: 'src/data/media-notes.json',
    entry: data[id] ?? null,
  })
}

async function handleContentSourceGet(requestUrl, res) {
  const url = new URL(requestUrl, 'http://localhost')
  const fileParam = url.searchParams.get('file')
  const target = await resolveEditableContentFile(fileParam)
  if (!target)
    return sendJson(res, 404, { ok: false, error: '未找到允许编辑的源文件' })

  const content = await readFile(target.resolved, 'utf8')
  return sendJson(res, 200, { ok: true, file: target.relative, content })
}

async function handleContentSourceSave(req, res) {
  const body = await readJsonBody(req)
  const target = await resolveEditableContentFile(body.file)
  if (!target)
    return sendJson(res, 400, { ok: false, error: '无效或不允许编辑的源文件路径' })

  if (typeof body.content !== 'string')
    return sendJson(res, 400, { ok: false, error: '文件内容必须是字符串' })

  await writeFile(target.resolved, body.content, 'utf8')
  return sendJson(res, 200, {
    ok: true,
    file: target.relative,
    bytes: Buffer.byteLength(body.content, 'utf8'),
  })
}

export function devEditorPlugin() {
  return {
    name: 'dev-source-editor',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const requestUrl = req.url ?? ''
        if (!requestUrl.startsWith('/__dev/'))
          return next()

        if (!isLoopbackRequest(req))
          return sendJson(res, 403, { ok: false, error: '仅允许本机开发访问' })

        const pathname = requestUrl.split('?')[0]
        try {
          if (pathname === '/__dev/media-note' && req.method === 'POST')
            return await handleMediaNoteSave(req, res)

          if (pathname === '/__dev/content-source' && req.method === 'GET')
            return await handleContentSourceGet(requestUrl, res)

          if (pathname === '/__dev/content-source' && req.method === 'POST')
            return await handleContentSourceSave(req, res)

          return sendJson(res, 405, { ok: false, error: '不支持的请求方法' })
        }
        catch (error) {
          const message = error instanceof Error ? error.message : '写入源文件失败'
          return sendJson(res, 500, { ok: false, error: message })
        }
      })
    },
  }
}
