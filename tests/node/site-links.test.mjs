import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { checkSiteLinks } from '../../scripts/site-links.mjs'

test('离线校验绝对站内地址、编码路径和跨页片段，保留浏览器的文本片段与外站地址', async (t) => {
  const root = await mkdtemp(path.join(tmpdir(), 'blog-dist-links-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const files = new Set()
  async function output(file, html) {
    const target = path.join(root, file)
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, html)
    files.add(target)
  }

  const home = `<link rel="canonical" href="https://example.test/">
  <a href="/%E6%96%87%E7%AB%A0/#%E7%AB%A0%E8%8A%82">章节</a>
  <a href="https://example.test/文章/#legacy">旧锚点</a>
  <a href="文章/#top">顶部</a>
  <a href="/文章/#:~:text=example">文本片段</a>
  <a href="/old/#preserved">重定向</a>
  <a href="https://others.example/elsewhere/#missing">外站</a>`
  await output('index.html', home)
  await output('文章/index.html', '<h2 id="章节">example</h2><a name="legacy"></a>')
  await output('old/index.html', '<meta http-equiv="refresh" content="0;url=/文章/">')
  await checkSiteLinks(root, files)

  await output('index.html', `${home}<a href="https://example.test/文章/#removed">失效锚点</a><img src="/missing.webp">`)
  await assert.rejects(checkSiteLinks(root, files), (error) => {
    assert.match(error.message, /https:\/\/example\.test\/文章\/#removed/)
    assert.match(error.message, /index\.html -> \/missing\.webp/)
    return true
  })
})
