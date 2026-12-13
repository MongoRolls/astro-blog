import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { pagefindDevPlugin } from '../../scripts/pagefind-dev-plugin.mjs'

test('clean 从兄弟目录调用只清理脚本所属项目，并保留共享依赖缓存', async (t) => {
  const sandbox = await mkdtemp(path.join(tmpdir(), 'astro-clean-'))
  t.after(() => rm(sandbox, { recursive: true, force: true }))
  const owner = path.join(sandbox, 'owner')
  const caller = path.join(sandbox, 'caller')
  const generated = ['dist', '.astro', 'node_modules/.astro']
  for (const root of [owner, caller]) {
    for (const dir of generated) {
      const directory = path.join(root, dir)
      await mkdir(directory, { recursive: true })
      await writeFile(path.join(directory, 'marker'), 'generated')
    }
  }
  await mkdir(path.join(owner, 'scripts'))
  const script = path.join(owner, 'scripts/clean.mjs')
  await copyFile(new URL('../../scripts/clean.mjs', import.meta.url), script)
  const clean = () => {
    const result = spawnSync(process.execPath, [script], { cwd: caller, encoding: 'utf8' })
    assert.equal(result.status, 0, result.stderr)
  }
  clean()
  for (const dir of generated) {
    await assert.rejects(readFile(path.join(owner, dir, 'marker')), { code: 'ENOENT' })
    assert.equal(await readFile(path.join(caller, dir, 'marker'), 'utf8'), 'generated')
  }
  await rm(path.join(owner, 'node_modules'), { recursive: true })
  await symlink(path.join(caller, 'node_modules'), path.join(owner, 'node_modules'), 'junction')
  await symlink(path.join(caller, 'dist'), path.join(owner, 'dist'), 'junction')
  clean()
  clean()
  assert.equal(await readFile(path.join(owner, 'node_modules/.astro/marker'), 'utf8'), 'generated')
  assert.equal(await readFile(path.join(owner, 'dist/marker'), 'utf8'), 'generated')
})

test('开发服务从自身项目提供 Pagefind GET 和 HEAD，索引重建后立即读取新文件', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'astro-pagefind-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  let middleware
  pagefindDevPlugin().configureServer({
    config: { root },
    middlewares: {
      use(fn) {
        middleware = fn
      },
    },
  })
  const server = createServer((req, res) => {
    middleware(req, res, (error) => {
      res.statusCode = error ? 500 : 404
      res.end(error?.message)
    })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const base = `http://127.0.0.1:${server.address().port}/pagefind/`
  const url = new URL('pagefind.js?attempt=1', base)
  const bundle = path.join(root, 'dist/pagefind')
  const file = path.join(bundle, 'pagefind.js')
  assert.equal((await fetch(url)).status, 404)
  await mkdir(path.join(bundle, 'index'), { recursive: true })
  await writeFile(file, 'export const index = "第一版"')
  const get = await fetch(url)
  const first = await get.text()
  assert.equal(first, 'export const index = "第一版"')
  assert.equal(get.headers.get('content-type'), 'text/javascript')
  assert.equal(get.headers.get('cache-control'), 'no-store')
  const head = await fetch(url, { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('content-length'), get.headers.get('content-length'))
  assert.equal(head.headers.get('content-length'), String(new TextEncoder().encode(first).length))
  assert.equal(await head.text(), '')

  await writeFile(path.join(bundle, 'index/索引 1.pf_index'), 'binary fragment')
  const fragment = await fetch(new URL('index/索引%201.pf_index', base))
  assert.equal(fragment.headers.get('content-type'), 'application/octet-stream')
  assert.equal(await fragment.text(), 'binary fragment')
  assert.equal((await fetch(url, { method: 'POST' })).status, 404)
  assert.equal((await fetch(new URL('index/', base))).status, 404)

  await rename(file, `${file}.old`)
  assert.equal((await fetch(url)).status, 404)
  await writeFile(file, 'export const index = "第二版，已重新构建"')
  assert.equal(await (await fetch(url)).text(), 'export const index = "第二版，已重新构建"')
})
