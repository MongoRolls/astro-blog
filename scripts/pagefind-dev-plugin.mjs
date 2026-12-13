import { open, realpath } from 'node:fs/promises'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'

const mimeTypes = new Map([
  ['.css', 'text/css'],
  ['.js', 'text/javascript'],
  ['.json', 'application/json'],
  ['.svg', 'image/svg+xml'],
  ['.wasm', 'application/wasm'],
])

export function pagefindDevPlugin() {
  return {
    name: 'pagefind-dev',
    apply: 'serve',
    configureServer(server) {
      const root = path.resolve(server.config.root, 'dist/pagefind')
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD')
          return next()
        const requestUrl = req.url ?? ''
        if (!requestUrl.startsWith('/pagefind/'))
          return next()

        let filePath
        try {
          const relative = decodeURIComponent(requestUrl.slice('/pagefind/'.length).split('?')[0])
          filePath = path.resolve(root, relative)
        }
        catch {
          res.statusCode = 400
          return res.end()
        }
        if (!filePath.startsWith(`${root}${path.sep}`))
          return next()

        let file
        try {
          const [bundle, target] = await Promise.all([realpath(root), realpath(filePath)])
          if (!target.startsWith(`${bundle}${path.sep}`))
            return next()
          file = await open(target)
          const info = await file.stat()
          if (!info.isFile())
            return next()
          res.statusCode = 200
          res.setHeader('Content-Type', mimeTypes.get(path.extname(filePath)) ?? 'application/octet-stream')
          res.setHeader('Content-Length', info.size)
          res.setHeader('Cache-Control', 'no-store')
          if (req.method === 'HEAD')
            return res.end()
          // 从同一文件描述符读取，重建期间替换文件也不会把两版响应混在一起。
          await pipeline(file.createReadStream(), res)
        }
        catch (error) {
          if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code))
            return next()
          if (!res.destroyed)
            return next(error)
        }
        finally {
          await file?.close()
        }
      })
    },
  }
}
