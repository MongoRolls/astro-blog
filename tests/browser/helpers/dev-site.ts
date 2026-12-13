import { copyFile, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { dev } from 'astro'
import { devEditorPlugin } from '../../../scripts/dev-editor-plugin.mjs'

/** 临时开发站点只共享依赖。内容文件、Astro/Vite 缓存及监听端口各自隔离。 */
export async function startDevSite(sources: string[], files: Record<string, string>) {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'astro-blog-dev-test-')))
  const repo = fileURLToPath(new URL('../../../', import.meta.url))
  let server: Awaited<ReturnType<typeof dev>> | undefined
  async function close() {
    try {
      await server?.stop()
    }
    finally {
      await rm(root, { recursive: true, force: true })
    }
  }

  try {
    await symlink(path.join(repo, 'node_modules'), path.join(root, 'node_modules'), 'junction')
    for (const file of sources) {
      const target = path.join(root, file)
      await mkdir(path.dirname(target), { recursive: true })
      await copyFile(path.join(repo, file), target)
    }
    for (const [file, content] of Object.entries(files)) {
      const target = path.join(root, file)
      await mkdir(path.dirname(target), { recursive: true })
      await writeFile(target, content)
    }
    server = await dev({
      root,
      configFile: false,
      logLevel: 'silent',
      cacheDir: './cache/astro',
      devToolbar: { enabled: false },
      server: { host: '127.0.0.1', port: 0 },
      vite: {
        cacheDir: path.join(root, 'cache/vite'),
        plugins: [devEditorPlugin()],
      },
    })
    return { root, url: `http://127.0.0.1:${server.address.port}`, close }
  }
  catch (error) {
    await close()
    throw error
  }
}
