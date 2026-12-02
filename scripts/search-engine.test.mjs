import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
// eslint-disable-next-line test/no-import-node-test -- 复用仓库现有的 Node 内置测试运行器。
import { test } from 'node:test'
import { loadSearchEngine, searchFirstPage } from '../src/scripts/search-engine.ts'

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

test('Pagefind 查询或首批详情失败时，用同一次查询降级', async (t) => {
  const origin = 'https://pagefind-runtime.test'
  const fixture = {
    created: 0,
    destroyed: 0,
    search: async () => ({ results: [] }),
  }
  const pagefind = `data:text/javascript,${encodeURIComponent(`
    export function createInstance() {
      const fixture = globalThis.pagefindRuntimeFixture
      fixture.created++
      return {
        init: async () => {},
        destroy: async () => { fixture.destroyed++ },
        search: query => fixture.search(query),
      }
    }
  `)}`
  const hooks = registerHooks({
    resolve(url, context, nextResolve) {
      if (!url.startsWith(`${origin}/pagefind/pagefind.js?`))
        return nextResolve(url, context)
      return { url: pagefind, shortCircuit: true }
    },
  })
  t.after(() => hooks.deregister())
  Object.assign(globalThis, {
    document: { documentElement: { lang: 'en' } },
    window: { location: { origin } },
    pagefindRuntimeFixture: fixture,
  })
  t.after(() => {
    delete globalThis.document
    delete globalThis.window
    delete globalThis.pagefindRuntimeFixture
  })

  let now = 0
  t.mock.method(Date, 'now', () => now)
  const originalFetch = globalThis.fetch
  const fetched = []
  t.mock.method(globalThis, 'fetch', (url) => {
    fetched.push(url)
    return originalFetch(url)
  })
  const makeItem = title => ({ url: `/${title}`, meta: { title }, excerpt: '' })
  const makeIndex = item => `data:application/json,${encodeURIComponent(JSON.stringify([item]))}`
  const makeMatch = item => ({ data: async () => item })

  await t.test('查询失败后降级一次，冷却后恢复正常结果顺序', async () => {
    const fallbackItem = makeItem('Query JSON')
    const indexUrl = makeIndex(fallbackItem)
    fixture.search = async () => {
      throw new Error('Pagefind index fetch failed')
    }
    const degraded = await searchFirstPage(indexUrl, 'en', 'query', 2)
    assert.deepEqual(degraded.data, [fallbackItem])
    assert.equal(fixture.destroyed, 1)

    const primary = [makeItem('Query Pagefind first'), makeItem('Query Pagefind second'), makeItem('Query Pagefind third')]
    fixture.search = async () => ({ results: primary.map(makeMatch) })
    now += 29_999
    assert.deepEqual((await searchFirstPage(indexUrl, 'en', 'query', 2)).data, [fallbackItem])
    assert.deepEqual(fetched, [indexUrl])
    assert.equal(fixture.created, 1)
    now += 1
    const recovered = await searchFirstPage(indexUrl, 'en', 'query', 2)
    assert.deepEqual(recovered.data, primary.slice(0, 2))
    assert.equal(recovered.results.length, 3)
    assert.equal(fixture.created, 2)
  })

  await t.test('详情分片失败后替换整批，不混用排序或加载剩余详情', async () => {
    const fallbackItem = makeItem('Fragment JSON')
    const indexUrl = makeIndex(fallbackItem)
    const requested = []
    fixture.search = async () => ({
      results: ['first', 'failed', 'unneeded'].map(title => ({
        data: async () => {
          requested.push(title)
          if (title === 'failed')
            throw new Error('Pagefind fragment fetch failed')
          return makeItem(title)
        },
      })),
    })

    const degraded = await searchFirstPage(indexUrl, 'en', 'fragment', 2)
    assert.deepEqual(degraded.data, [fallbackItem])
    assert.equal(degraded.results.length, 1)
    assert.deepEqual(requested, ['first', 'failed'])
    assert.equal(fixture.destroyed, 2)
  })

  await t.test('已过期查询的错误不会触发降级或清理当前引擎', async () => {
    const indexUrl = makeIndex(makeItem('Stale JSON'))
    const started = Promise.withResolvers()
    const query = Promise.withResolvers()
    let isCurrent = true
    fixture.search = () => {
      started.resolve()
      return query.promise
    }
    const pending = searchFirstPage(indexUrl, 'en', 'stale', 2, () => isCurrent)
    await started.promise
    isCurrent = false
    query.reject(new Error('Stale query failed'))
    assert.equal(await pending, undefined)
    assert.equal(fetched.includes(indexUrl), false)
    assert.equal(fixture.destroyed, 2)

    const primary = makeItem('Current Pagefind')
    fixture.search = async () => ({ results: [makeMatch(primary)] })
    const created = fixture.created
    assert.deepEqual((await searchFirstPage(indexUrl, 'en', 'current', 2)).data, [primary])
    assert.equal(fixture.created, created)
  })
})
