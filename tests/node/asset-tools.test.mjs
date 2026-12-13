import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const project = fileURLToPath(new URL('../../', import.meta.url))
const fetchMock = new URL('./fixtures/mock-oss.mjs', import.meta.url).href

async function workspace(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'astro-blog-assets-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await cp(path.join(project, 'scripts'), path.join(root, 'scripts'), { recursive: true })
  await mkdir(path.join(root, 'src'))
  for (const directory of ['node_modules', 'src/config', 'src/utils', 'src/publishing'])
    await symlink(path.join(project, directory), path.join(root, directory), 'junction')
  return root
}

function run(root, script, args = [], { preload, env } = {}) {
  const result = spawnSync(process.execPath, [...(preload ? ['--import', preload] : []), `scripts/${script}.mjs`, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  })
  if (result.error)
    throw result.error
  return { status: result.status, output: result.stdout + result.stderr }
}

async function sync(root, responses, args = [], credentials = true) {
  const log = path.join(root, 'requests.jsonl')
  await writeFile(log, '')
  const result = run(root, 'oss-sync', args, {
    preload: fetchMock,
    env: {
      OSS_ACCESS_KEY_ID: credentials ? 'test-only' : '',
      OSS_ACCESS_KEY_SECRET: credentials ? 'test-only' : '',
      OSS_BUCKET: 'asset-tool-tests',
      OSS_REGION: 'oss-cn-shenzhen',
      OSS_PREFIX: 'blog',
      MOCK_OSS_LOG: log,
      MOCK_OSS_RESPONSES: JSON.stringify(responses),
    },
  })
  const requests = (await readFile(log, 'utf8')).split('\n').filter(Boolean).map(line => JSON.parse(line))
  return { ...result, requests }
}

test('OSS 预览、错误参数和重名检测均在联网前完成', async (t) => {
  const root = await workspace(t)
  const directory = path.join(root, 'public/blog/样本')
  await mkdir(directory, { recursive: true })
  await writeFile(path.join(directory, 'cover 2.webp'), 'local image')
  const preview = await sync(root, [], ['--dry-run'], false)
  assert.equal(preview.status, 0, preview.output)
  assert.match(preview.output, /实际上传 0/)
  assert.ok(preview.output.includes(`/blog/${encodeURIComponent('样本')}/cover-2.webp`))
  assert.deepEqual(preview.requests, [])
  const typo = await sync(root, [], ['--dryrun'])
  assert.notEqual(typo.status, 0)
  assert.deepEqual(typo.requests, [])
  await writeFile(path.join(directory, 'cover-2.webp'), 'different image')
  for (const args of [['--dry-run'], ['--force']]) {
    const conflict = await sync(root, [], args)
    assert.notEqual(conflict.status, 0)
    assert.match(conflict.output, /OSS 目标冲突/)
    assert.deepEqual(conflict.requests, [])
  }
  const selection = ['--only', 'public/blog/样本/./cover 2.webp']
  const selected = await sync(root, [], ['--dry-run', ...selection], false)
  assert.equal(selected.status, 0, selected.output)
  assert.match(selected.output, /计划 1，实际上传 0/)
  await symlink(directory, path.join(root, 'staged'), 'junction')
  const written = await sync(root, [200, 200], ['--force', '--only', 'staged/cover 2.webp'])
  assert.equal(written.status, 0, written.output)
  assert.deepEqual(written.requests.map(r => r.method), ['PUT', 'HEAD'])
  assert.ok(written.requests.every(r => selected.output.includes(r.url)))
  const missing = await sync(root, [], [...selection, '--only', 'missing.webp'])
  assert.notEqual(missing.status, 0)
  assert.match(missing.output, /未匹配.*missing\.webp/)
  assert.deepEqual(missing.requests, [])
})

test('OSS 只为确认缺失的对象创建文件，成功后 HEAD 校验，失败后可以重跑', async (t) => {
  const root = await workspace(t)
  await mkdir(path.join(root, 'public'), { recursive: true })
  await writeFile(path.join(root, 'public/logo.png'), await sharp({ create: { width: 2, height: 2, channels: 3, background: '#fff' } }).jpeg().toBuffer())
  for (const status of [403, 503]) {
    const denied = await sync(root, [status])
    assert.notEqual(denied.status, 0)
    assert.match(denied.output, new RegExp(`HEAD ${status}`))
    assert.match(denied.output, /RequestId=fixture-id/)
    assert.deepEqual(denied.requests.map(r => r.method), ['HEAD'])
  }

  const offline = await sync(root, [null])
  assert.notEqual(offline.status, 0)
  assert.match(offline.output, /HEAD 请求失败/)
  assert.deepEqual(offline.requests.map(r => r.method), ['HEAD'])

  const incomplete = await sync(root, [404, 200, 404])
  assert.notEqual(incomplete.status, 0)
  assert.match(incomplete.output, /PUT 成功后 HEAD 返回 404/)
  const mismatch = await sync(root, [404, 200, { status: 200, headers: { 'Content-Length': '1' } }])
  assert.notEqual(mismatch.status, 0)
  assert.match(mismatch.output, /上传后大小不一致/)
  const created = await sync(root, [404, 200, 200])
  assert.equal(created.status, 0, created.output)
  assert.deepEqual(created.requests.map(r => r.method), ['HEAD', 'PUT', 'HEAD'])
  assert.equal(created.requests[1].forbidOverwrite, 'true')
  assert.equal(created.requests[1].contentType, 'image/jpeg')
  const repeat = await sync(root, [200])
  assert.equal(repeat.status, 0, repeat.output)
  assert.match(repeat.output, /上传 0，跳过 1/)
  assert.deepEqual(repeat.requests.map(r => r.method), ['HEAD'])

  const race = await sync(root, [404, { status: 409, code: 'FileAlreadyExists' }, 200])
  assert.equal(race.status, 0, race.output)
  assert.match(race.output, /上传 0，跳过 1/)
  const immutable = await sync(root, [404, { status: 409, code: 'FileImmutable' }])
  assert.notEqual(immutable.status, 0)
  assert.match(immutable.output, /PUT 409 \(FileImmutable\)/)
  const forced = await sync(root, [200, 200], ['--force'])
  assert.equal(forced.status, 0, forced.output)
  assert.deepEqual(forced.requests.map(r => r.method), ['PUT', 'HEAD'])
  assert.equal(forced.requests[0].forbidOverwrite, undefined)
})

test('封面准备输出 WebP，超预算或参数错误时保留上一版', async (t) => {
  const root = await workspace(t)
  const file = path.join(root, 'source.png')
  await sharp({ create: { width: 320, height: 240, channels: 4, background: '#9ac7' } }).png().toFile(file)
  const args = [file, 'sample', '--name', 'cover-v2.webp']
  const generated = run(root, 'prepare-cover', args)
  assert.equal(generated.status, 0, generated.output)
  const dir = path.join(root, 'public/blog/sample')
  const output = path.join(dir, 'cover-v2.webp')
  const original = await readFile(output)
  const metadata = await sharp(original).metadata()
  assert.deepEqual([metadata.format, metadata.width, metadata.height, metadata.space, metadata.exif], ['webp', 1200, 630, 'srgb', undefined])
  assert.ok(original.length <= 150 * 1024)
  const rgba = await sharp(original).raw().toBuffer()
  for (const [channel, expected] of [153, 170, 204, 119].entries())
    assert.ok(Math.abs(rgba[channel] - expected) <= 3, '半透明原图应保留颜色与透明度')
  const siteOg = run(root, 'prepare-cover', [file, '--site-og'])
  assert.equal(siteOg.status, 0, siteOg.output)
  assert.deepEqual(await readFile(path.join(root, 'public/cover-images/og-default.webp')), original)
  await sharp(randomBytes(1200 * 630 * 3), { raw: { width: 1200, height: 630, channels: 3 } }).png().toFile(file)
  const oversized = run(root, 'prepare-cover', [...args, '--quality', '40'])
  assert.notEqual(oversized.status, 0)
  assert.match(oversized.output, /超过 150 KB/)
  assert.deepEqual(await readFile(output), original)
  assert.deepEqual(await readdir(dir), ['cover-v2.webp'])
  for (const name of ['sub/cover.webp', 'sub\\cover.webp', 'cover#2.webp']) {
    const invalid = run(root, 'prepare-cover', [file, 'sample', '--name', name])
    assert.notEqual(invalid.status, 0)
    assert.match(invalid.output, /--name/)
  }
})

test('封面巡检使用 Astro frontmatter，识别损坏与伪装图片并可修复重试', async (t) => {
  const root = await workspace(t)
  const posts = path.join(root, 'src/content/blog')
  const og = path.join(root, 'public/cover-images/og-default.webp')
  await mkdir(posts, { recursive: true })
  await mkdir(path.dirname(og), { recursive: true })
  await cp(path.join(project, 'public/cover-images/og-default.webp'), og)
  await writeFile(path.join(posts, 'sample.mdx'), '---\ntitle: Demo\nseo: {image: {src: sample/custom.webp, alt: "Cover: sample"}}\n---\n')
  await writeFile(path.join(posts, 'later.md'), '---\ntitle: Later\npublishDate: 2999-01-01\n---\n')
  for (const name of ['alpha', 'beta']) {
    await mkdir(path.join(posts, name))
    await writeFile(path.join(posts, name, 'index.md'), `---\ntitle: ${name}\nseo: {image: {src: ${name}/cover.webp, alt: ${name}}}\n---\n`)
  }
  const audit = () => run(root, 'audit-covers', ['--strict'])
  const initial = audit()
  assert.equal(initial.status, 0, initial.output)
  assert.match(initial.output, /3\/3 篇/)
  const cover = path.join(root, 'public/blog/sample/custom.webp')
  await mkdir(path.dirname(cover), { recursive: true })
  await writeFile(cover, 'truncated image')
  const broken = audit()
  assert.notEqual(broken.status, 0)
  assert.match(broken.output, /无法读取封面.*custom\.webp/)
  await writeFile(cover, await sharp(og).png().toBuffer())
  const disguised = audit()
  assert.notEqual(disguised.status, 0)
  assert.match(disguised.output, /png ≠ webp/)
  await cp(og, cover)
  const repaired = audit()
  assert.equal(repaired.status, 0, repaired.output)
  assert.match(repaired.output, /2 张/)
})
