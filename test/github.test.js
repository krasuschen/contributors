import assert from 'node:assert/strict'
import test from 'node:test'
import { contributionIndex, lookup } from '../src/github.js'

const repository = 'langgenius/dify'
const first = { login: 'crazywoola', kind: 'issue', title: 'First issue', date: '2023-05-07T12:00:00Z', ref: '1' }
const snapshot = { repository, complete: true, contributors: { crazywoola: first } }

test('indexed hits and misses make no GitHub requests', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected GitHub request'))
  const index = contributionIndex(snapshot, repository)
  const results = await Promise.all(Array.from({ length: 200 }, (_, i) => lookup(i % 2 ? 'CrazyWoola' : `unknown-${i}`, repository, { index })))
  assert.ok(results.every((result, i) => result === (i % 2 ? first : null)))
  assert.equal(await lookup('pending', repository, { index, allowLive: true }), null)
  assert.equal(fetch.mock.callCount(), 0)
})

test('an unavailable or incomplete snapshot cannot trigger a production fallback', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('Unexpected GitHub request'))
  for (const data of [null, { ...snapshot, repository: 'other/project' }, { ...snapshot, complete: false }, { ...snapshot, contributors: {} }, { ...snapshot, contributors: ['not a lookup'] }]) {
    const index = contributionIndex(data, repository)
    for (const username of ['crazywoola', 'missing']) {
      await assert.rejects(lookup(username, repository, { index }), { message: 'indexUnavailable' })
    }
  }
  assert.equal(fetch.mock.callCount(), 0)
})

test('explicit development lookup still uses the public GitHub API without a snapshot', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    if (url.pathname === '/users/pending') return Response.json({ login: 'Pending' })
    if (url.pathname === `/repos/${repository}/commits`) return Response.json([])
    if (url.pathname === '/search/issues') return Response.json({ items: [{ title: first.title, created_at: first.date, number: 1 }] })
    assert.fail(`Unexpected request ${url}`)
  })
  assert.deepEqual(await lookup('pending', repository, { allowLive: true }), { ...first, login: 'Pending' })
  assert.equal(fetch.mock.callCount(), 3)
})
