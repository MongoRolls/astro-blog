import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- No external test dependency is needed.
import { test } from 'node:test'
import { commentDrafts } from '../src/scripts/comment-drafts.ts'
import { hasTooManyLinks, publicWebsite, readSnapshot, reservedNickname, sameComments, validateMessages, withPublishedComment } from '../src/scripts/comment-model.ts'
import { commentLength, commentStickerGroups, commentStickerPath, stickerDeletionRange } from '../src/scripts/comment-stickers.ts'

function row(id, parent = null, root = id, created = 1) {
  return {
    id,
    parent,
    root,
    created,
    owner: 0,
    nick: 'test',
    body: 'test',
  }
}

test('valid discussion sorts consistently', () => {
  const root = row('a')
  const reply = row('b', 'a', 'a', 3)
  assert.deepEqual(validateMessages([reply, root]), [root, reply])
})
test('rejects duplicates, missing parents and cycles', () => {
  assert.throws(() => validateMessages([row('a'), row('a')]))
  assert.throws(() => validateMessages([row('b', 'a', 'a')]))
  assert.throws(() => validateMessages([row('a', 'b', 'a'), row('b', 'a', 'a')]))
})
test('rejects cross-root replies', () => {
  assert.throws(() => validateMessages([row('a'), row('b'), row('c', 'b', 'a')]))
})
test('rejects mismatched and older snapshots', () => {
  assert.throws(() => readSnapshot({ thread: 'other', version: 1, comments: [] }, 'x', 0))
  assert.throws(() => readSnapshot({ thread: 'x', version: 1, comments: [] }, 'x', 2))
  assert.deepEqual(readSnapshot({ thread: 'x', version: 2, comments: [] }, 'x', 2), { version: 2, comments: [] })
})

test('places ancestors first even on tied timestamps or an older imported reply', () => {
  const root = row('root', null, 'root', 2)
  const parent = row('z', 'root', 'root', 2)
  const child = row('a', 'z', 'root', 2)
  const imported = row('early', 'a', 'root', 1)
  const input = [imported, child, root, parent]
  assert.deepEqual(validateMessages(input), [root, parent, child, imported])
  assert.deepEqual(input, [imported, child, root, parent])
})

test('keeps unrelated discussions in root date order even when a reply predates its root', () => {
  const one = row('one', null, 'one', 2)
  const two = row('two', null, 'two', 3)
  const reply = row('reply', 'two', 'two', 1)
  assert.deepEqual(validateMessages([reply, two, one]).filter(m => !m.parent), [one, two])
})

test('keeps a published row through a stale read and accepts a later moderation', () => {
  const initial = { thread: 'x', version: 7, comments: [row('a')] }
  const posted = row('b', 'a', 'a', 2)
  const updated = withPublishedComment(readSnapshot(initial, 'x', 0), posted)
  assert.equal(updated.version, 8)
  assert.deepEqual(updated.comments, [row('a'), posted])
  assert.throws(() => readSnapshot(initial, 'x', updated.version))
  assert.deepEqual(withPublishedComment(updated, posted), updated)
  assert.deepEqual(readSnapshot({ ...initial, version: 9 }, 'x', updated.version).comments, initial.comments)
})

function draftStorage() {
  const values = new Map()
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  }
}

const blank = { body: '', nick: '', website: '', token: '', receipt: '', needsEmail: false }

test('preserves a website-only draft and isolates threads, languages and reply targets', () => {
  const storage = draftStorage()
  const zh = commentDrafts('zh-CN:tools', () => storage)
  const en = commentDrafts('en:tools', () => storage)
  const website = { ...blank, website: 'https://example.org/' }
  zh.write(null, website)
  zh.write('a', { ...blank, body: 'reply' })
  assert.deepEqual(zh.read(null), website)
  assert.equal(zh.read('a').body, 'reply')
  assert.deepEqual(zh.read('b'), blank)
  assert.deepEqual(en.read(null), blank)
  zh.write(null, blank)
  assert.equal(storage.getItem('mc/zh-CN:tools/main'), null)
  assert.equal(zh.read('a').body, 'reply')
})

test('keeps the retry token and receipt but never serializes an email field', () => {
  const storage = draftStorage()
  const drafts = commentDrafts('en:tools', () => storage)
  const draft = { ...blank, body: 'hello', needsEmail: true, token: 'token', receipt: 'id' }
  drafts.write(null, { ...draft, email: 'private@example.org' })
  assert.deepEqual(JSON.parse(storage.getItem('mc/en:tools/main')), draft)
  assert.deepEqual(drafts.read(null), draft)
})

test('tolerates unavailable storage, stale values after quota errors, and malformed drafts', () => {
  const storage = draftStorage()
  const key = 'mc/en:tools/main'
  storage.setItem(key, '{')
  let blocked = false
  const drafts = commentDrafts('en:tools', () => {
    if (blocked)
      throw new Error('Storage disabled')
    return storage
  })
  assert.deepEqual(drafts.read(null), blank)
  storage.setItem(key, '{"body":"old","nick":false,"receipt":5}')
  assert.deepEqual(drafts.read(null), { ...blank, body: 'old' })
  blocked = true
  drafts.write(null, { ...blank, body: 'current' })
  drafts.write('a', { ...blank, body: 'reply' })
  assert.equal(drafts.read('a').body, 'reply')
  blocked = false
  assert.equal(drafts.read(null).body, 'current')
  drafts.write(null, blank)
  assert.deepEqual(drafts.read(null), blank)
})

test('counts each available sticker as one and keeps unrecognized markers as text', () => {
  for (const group of commentStickerGroups) {
    for (const { id } of group.items) {
      assert.equal(commentLength(`[smoji:${id}]`), 1, id)
      assert.match(commentStickerPath(id), /^https:\/\/s3-cdn\.zsh\.moe\/smoji\//)
    }
  }
  assert.equal(commentLength('🍋中[smoji:hello][smoji:ext-obdjienegjdi]'), 4)
  assert.equal(commentLength('[smoji:unknown]'), '[smoji:unknown]'.length)
  assert.equal(commentStickerPath('unknown'), '')
})

test('deletes an adjacent known sticker as a unit without changing normal text editing', () => {
  const first = '[smoji:hello]'
  const second = '[smoji:ext-obdjienegjdi]'
  const value = `🍋${first}${second}!`
  const caret = 2 + first.length
  assert.deepEqual(stickerDeletionRange(value, caret, 'Backspace'), [2, caret])
  assert.deepEqual(stickerDeletionRange(value, caret, 'Delete'), [caret, caret + second.length])
  assert.equal(stickerDeletionRange(value, 4, 'Backspace'), undefined)
  assert.equal(stickerDeletionRange(value, value.length, 'Backspace'), undefined)
  assert.equal(stickerDeletionRange('[smoji:unknown]', 0, 'Delete'), undefined)
})

test('mirrors reserved names and the three-link limit without blocking ordinary names', () => {
  for (const name of ['ＡＤＭＩＮ', '  MongoRolls ', '博主', 'Admin'])
    assert.equal(reservedNickname(name), true)
  for (const name of ['', '管理员小明', 'admin123'])
    assert.equal(reservedNickname(name), false)
  assert.equal(hasTooManyLinks('https://a HTTP://b http://c'), false)
  assert.equal(hasTooManyLinks('https://a HTTP://b http://c\nHttps://d'), true)
})

test('only gives an author link to plain HTTP(S) websites without credentials', () => {
  assert.equal(publicWebsite('HTTPS://EXAMPLE.ORG'), 'https://example.org/')
  assert.equal(publicWebsite('http://[::1]:8080/about'), 'http://[::1]:8080/about')
  for (const url of [null, 123, '//example.org', 'mailto:a@example.org', 'https://x:y@example.org', 'https://@example.org', 'https://example.org:', 'https://example.org:0', 'https://example.org/space here', 'https://example.org\\path', 'https:///example.org', 'http://[bad]']) {
    assert.equal(publicWebsite(url), undefined)
  }
})

test('retains the DOM only for an identical public discussion in the same order', () => {
  const original = [row('a'), row('b')]
  assert.equal(sameComments(original, structuredClone(original)), true)
  assert.equal(sameComments(original, [...original].reverse()), false)
  assert.equal(sameComments(original, original.slice(1)), false)
  for (const change of [{ owner: 1 }, { body: 'updated' }, { nick: 'nickname' }, { website: 'https://example.org/' }, { created: 2 }, { parent: 'b' }, { root: 'b' }]) {
    assert.equal(sameComments(original, [{ ...original[0], ...change }, original[1]]), false)
  }
})

test('handles deeply nested imported replies without recursive traversal', () => {
  const chain = Array.from({ length: 10_000 }, (_, index) =>
    row(String(index), index === 0 ? null : String(index - 1), '0', index % 7))
  const ordered = validateMessages(chain.toReversed())
  assert.deepEqual(ordered, chain)
  assert.throws(() => validateMessages([{ ...chain[0], parent: '9999' }, ...chain.slice(1)]))
})
