import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
// eslint-disable-next-line test/no-import-node-test -- 复用仓库现有的 Node 内置测试运行器。
import { test } from 'node:test'
import { loadSearchEngine } from '../src/scripts/search-engine.ts'

test('降级搜索优先匹配标题，并保留组内顺序', async () => {
  const items = [
    { url: '/body', meta: { title: 'First' }, excerpt: '', searchText: 'mentions Git' },
    { url: '/title', meta: { title: 'Git tips' }, excerpt: 'Git', searchText: 'Git' },
    { url: '/excerpt', meta: { title: 'Third' }, excerpt: 'Git workflow' },
    { url: '/also-title', meta: { title: 'Using GIT' }, excerpt: '' },
    { url: '/unrelated', meta: { title: 'CSS' }, excerpt: '' },
  ]
  // 通过内联 JSON 索引覆盖降级路径，无需浏览器或网络。
  const indexUrl = `data:application/json,${encodeURIComponent(JSON.stringify(items))}`
  const engine = await loadSearchEngine(indexUrl, 'en')
  const { results } = await engine.search('gIt')
  assert.deepEqual(await Promise.all(results.map(result => result.data())), [items[1], items[3], items[0], items[2]])
  assert.deepEqual((await engine.search('no match')).results, [])
})

test('Pagefind 能从临时故障及语言切换中恢复', async (t) => {
  const origin = 'https://pagefind.test'
  const moduleUrl = source => `data:text/javascript,${encodeURIComponent(source)}`
  const pagefind = moduleUrl(`
    export function createInstance() {
      return {
        init: async () => {},
        destroy: async () => {},
        search: async () => ({ results: [] }),
      }
    }
  `)
  let attempts = 0
  const hooks = registerHooks({
    resolve(url, context, nextResolve) {
      if (!url.startsWith(`${origin}/pagefind/pagefind.js?`))
        return nextResolve(url, context)
      if (++attempts === 1)
        throw new Error('Pagefind temporarily unavailable')
      return { url: pagefind, shortCircuit: true }
    },
  })
  t.after(() => hooks.deregister())

  const html = { lang: 'en' }
  Object.assign(globalThis, { document: { documentElement: html }, window: { location: { origin } } })
  t.after(() => {
    delete globalThis.document
    delete globalThis.window
  })
  let now = 0
  t.mock.method(Date, 'now', () => now)

  const item = { url: '/test', meta: { title: 'Fallback' }, excerpt: '' }
  const indexUrl = `data:application/json,${encodeURIComponent(JSON.stringify([item]))}`
  await t.test('连续搜索复用降级索引，冷却后只初始化一次 Pagefind', async () => {
    const fallback = await loadSearchEngine(indexUrl, 'en')
    assert.deepEqual(await (await fallback.search('fallback')).results[0].data(), item)
    now += 29_999
    assert.equal(await loadSearchEngine(indexUrl, 'en'), fallback)
    now += 1
    const pending = loadSearchEngine(indexUrl, 'en')
    assert.equal(loadSearchEngine(indexUrl, 'en'), pending)
    const recovered = await pending
    assert.deepEqual((await recovered.search('fallback')).results, [])
    assert.equal(await loadSearchEngine(indexUrl, 'en'), recovered)
  })

  await t.test('语言切换只影响当前请求，切回后不等待冷却', async () => {
    html.lang = 'zh-CN'
    const pending = loadSearchEngine(indexUrl, 'zh-CN')
    html.lang = 'en'
    const fallback = await pending
    assert.deepEqual(await (await fallback.search('fallback')).results[0].data(), item)
    html.lang = 'zh-CN'
    const recovered = await loadSearchEngine(indexUrl, 'zh-CN')
    assert.deepEqual((await recovered.search('fallback')).results, [])
  })
})
