import assert from 'node:assert/strict'
import test from 'node:test'
import { getPostTagBadges, getRelatedPostLists } from '../../src/publishing/tags.ts'

test('等价标签保留首个显示名，空标签不生成徽章', () => {
  const badges = getPostTagBadges(['Ａstro JS', 'astro-js', '---', '', '中文'])
  assert.deepEqual(badges.map(({ name, id }) => [name, id]), [
    ['Ａstro JS', 'astro-js'],
    ['中文', '中文'],
  ])
  assert.equal(badges[0].tone, getPostTagBadges(['astro-js'])[0].tone)
})

test('相关文章按去重后的共同标签数排序，同分保留归档顺序，排除自身', () => {
  const posts = [
    ['Astro', '中文'],
    ['其他'],
    ['中文', '中文'],
    ['ＡＳＴＲＯ'],
    ['astro', '中文'],
  ].map((tags, id) => ({ id: String(id), data: { tags } }))
  const [related, noMatch] = getRelatedPostLists(posts, 3)
  assert.deepEqual(related, [posts[4], posts[2], posts[3]])
  assert.deepEqual(noMatch, [posts[0], posts[2], posts[3]])
})
