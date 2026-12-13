import assert from 'node:assert/strict'
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { test } from 'node:test'
import { devEditorPlugin } from '../../scripts/dev-editor-plugin.mjs'

async function setup(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'blog-dev-editor-'))
  await mkdir(path.join(root, 'src/content/blog'), { recursive: true })
  await mkdir(path.join(root, 'src/data'), { recursive: true })
  let handle
  devEditorPlugin().configureServer({
    config: { root },
    middlewares: { use: middleware => handle = middleware },
  })
  const server = createServer((req, res) => handle(req, res, () => res.writeHead(404).end()))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(root, { recursive: true, force: true })
  })
  const base = `http://127.0.0.1:${server.address().port}/__dev/`
  return {
    root,
    getSource: file => fetch(`${base}content-source?file=${encodeURIComponent(file)}`).then(response => response.json()),
    post: (endpoint, body) => fetch(base + endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  }
}

test('同一源文件的并行保存识别过期版本，返回可用于合并的磁盘内容', async (t) => {
  const { root, getSource, post } = await setup(t)
  const file = 'src/content/blog/测试.md'
  await writeFile(path.join(root, file), '初稿\n')
  const { revision } = await getSource(file)
  const updates = ['第一位作者\n', '第二位作者\n']
  const responses = await Promise.all(updates.map(content => post('content-source', { file, content, revision })))
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409])

  const winner = updates[responses.findIndex(r => r.ok)]
  const conflict = await responses.find(r => !r.ok).json()
  assert.equal(conflict.content, winner)
  assert.notEqual(conflict.revision, revision)
  assert.equal(await readFile(path.join(root, file), 'utf8'), winner)
  // 请求响应丢失后，重发同一内容仍是成功的保存。
  assert.equal((await post('content-source', { file, content: winner, revision })).status, 200)
  const merged = updates.join('')
  assert.equal((await post('content-source', { file, content: merged, revision: conflict.revision })).status, 200)
  assert.equal((await getSource(file)).content, merged)
  assert.deepEqual(await readdir(path.join(root, 'src/content/blog')), ['测试.md'])
})

test('外部编辑之后拒绝过期保存；原有无版本客户端仍能写入', async (t) => {
  const { root, getSource, post } = await setup(t)
  const file = 'src/content/blog/editor.mdx'
  await writeFile(path.join(root, file), 'draft')
  const { revision } = await getSource(file)
  await writeFile(path.join(root, file), 'saved in IDE')
  assert.equal((await post('content-source', { file, revision, content: 'stale edit' })).status, 409)
  assert.equal((await getSource(file)).content, 'saved in IDE')
  assert.equal((await post('content-source', { file, content: 'legacy' })).status, 200)
})

test('同时保存媒体短评时合并每个条目和语言，坏文件不会被空数据覆盖', async (t) => {
  const { root, post } = await setup(t)
  const file = path.join(root, 'src/data/media-notes.json')
  await writeFile(file, 'broken')
  assert.equal((await post('media-note', { id: 'a', note: '新短评' })).status, 500)
  assert.equal(await readFile(file, 'utf8'), 'broken')
  await writeFile(file, '{}\n')
  if (process.platform !== 'win32')
    await chmod(file, 0o660)
  const entries = Array.from({ length: 8 }, (_, i) => `work-${i}`)
  const saves = entries.flatMap(id => ['zh-CN', 'en'].map(locale => post('media-note', {
    id,
    locale,
    note: `${id} ${locale}`,
    rating: 3.5,
  })))
  for (const response of await Promise.all(saves))
    assert.equal(response.status, 200)
  if (process.platform !== 'win32')
    assert.equal((await stat(file)).mode & 0o777, 0o660)
  const stored = JSON.parse(await readFile(file, 'utf8'))
  for (const id of entries) {
    assert.deepEqual(stored[id], {
      note: { 'zh-CN': `${id} zh-CN`, 'en': `${id} en` },
      rating: 3.5,
    })
  }
  await post('media-note', { id: entries[0], note: '' })
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8'))[entries[0]].note, { en: 'work-0 en' })
})

test('无效或超限的保存请求返回可读错误，不影响下一次有效写入', async (t) => {
  const { root, post } = await setup(t)
  const file = 'src/content/blog/size.md'
  await writeFile(path.join(root, file), 'original')
  assert.equal((await post('content-source', null)).status, 400)
  const tooLarge = await post('content-source', { file, content: '文'.repeat(700_000) })
  assert.equal(tooLarge.status, 413)
  assert.match((await tooLarge.json()).error, /2 MiB/)
  assert.equal(await readFile(path.join(root, file), 'utf8'), 'original')
  assert.equal((await post('content-source', { file, content: 'recovered' })).status, 200)
})
