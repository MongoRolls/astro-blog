import assert from 'node:assert/strict'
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
