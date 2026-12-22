import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test -- No external test dependency is needed.
import { test } from 'node:test'
import { readSnapshot, validateMessages } from '../src/scripts/comment-model.ts'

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
