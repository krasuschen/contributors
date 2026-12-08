import assert from 'node:assert/strict'
import test from 'node:test'
import { createMergeFeed, photoPRsByMember } from '../src/graduation-merge-feed.js'

const release = { repository: 'example/project', tag: '1.0.0', headSha: 'abc' }
const record = { number: 3, title: 'Release', mergedAt: '2025-01-10', url: 'https://github.com/example/project/pull/3' }
const nextTurn = () => new Promise(resolve => setImmediate(resolve))

test('class photo keeps each author’s two most recent merged PR records, newest first', () => {
  const contributors = [
    { login: 'alice', githubId: '12', count: 80 }, { login: 'old-snapshot', count: 25 },
    { login: 'shared', githubId: '13', count: 7 }, { login: 'SHARED', githubId: '14', count: 6 },
    { login: 'commit-only', count: 3 }
  ]
  const pr = (number, author, authorId, day = 2) => ({ number, author, authorId, mergedAt: `2025-02-0${day}T09:00:00Z` })
  const records = [pr(32, 'old-name', 12), pr(7, 'Alice'), pr(98, 'alice', 12, 1), pr(32, 'old-name', 12),
    pr(4, 'SHARED'), pr(5, 'shared', 14), pr(6, 'alice', 99), pr(8, 'OLD-SNAPSHOT', 77),
    pr(9, 'absent'), pr(10, null), { ...pr(11, 'alice'), mergedAt: null }, pr(2, 'alice', 12, 3)]
  const byMember = photoPRsByMember(contributors, records)
  assert.deepEqual(byMember.map(prs => prs.map(pr => pr.number)), [[2, 32], [8], [], [5], []])
  assert.equal(byMember[0][0], records.at(-1))
  assert.equal(byMember[0][1], records[3])
  assert.deepEqual(photoPRsByMember(contributors, []), contributors.map(() => []))
})

test('the premiere and cottage share in-flight and complete records, and discard a superseded response', async t => {
  const feed = createMergeFeed()
  const requests = []
  t.mock.method(globalThis, 'fetch', (url, { signal }) => new Promise(resolve => requests.push({ url, signal, resolve })))
  const a = [], b = []
  feed.setRelease(release, 'first')
  const leaveA = feed.subscribe(state => a.push(state))
  const leaveB = feed.subscribe(state => b.push(state))
  assert.equal(requests.length, 1)
  leaveA()
  assert.equal(requests[0].signal.aborted, false)
  feed.setRelease({ ...release, tag: '1.0.1' }, 'second')
  assert.equal(requests[0].signal.aborted, true)
  assert.match(requests[1].url, /1\.0\.1\/merges$/)
  requests[0].resolve(Response.json({ status: 'ready', records: [] }))
  requests[1].resolve(Response.json({ status: 'ready', records: [record] }))
  await nextTurn()
  assert.deepEqual(b.map(state => state.status), ['loading', 'loading', 'ready'])
  assert.deepEqual(a.map(state => state.status), ['loading'])
  leaveB()
  let cached
  feed.subscribe(state => { cached = state })()
  assert.deepEqual(cached.records, [record])
  assert.equal(requests.length, 2)
})

test('the merge feed honors a shared cooldown, cancels unused work and retries malformed responses', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  const responses = [
    Response.json({ status: 'pending', records: [record] }, { status: 202, headers: { 'Retry-After': '20' } }),
    Response.json({ status: 'ready', records: [{ ...record, url: 'https://elsewhere.example/3' }] }),
    Response.json({ status: 'ready', records: [record] })
  ]
  const fetcher = t.mock.method(globalThis, 'fetch', async () => responses.shift())
  const feed = createMergeFeed()
  let state
  const observe = update => { state = update }
  feed.setRelease(release, 'first')
  const stop = feed.subscribe(observe)
  await nextTurn()
  assert.equal(state.status, 'pending')
  stop()
  t.mock.timers.tick(5000)
  const leave = feed.subscribe(observe)
  feed.retry()
  t.mock.timers.tick(14999)
  assert.equal(fetcher.mock.callCount(), 1)
  t.mock.timers.tick(1)
  await nextTurn()
  assert.equal(state.status, 'error')
  assert.deepEqual(state.records, [record])
  feed.retry()
  await nextTurn()
  assert.equal(state.status, 'ready')
  leave()
})

test('pending batches retain earlier verified merges while a completed refresh replaces them', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const other = { ...record, number: 4, url: 'https://github.com/example/project/pull/4' }
  const responses = [[record], [other], [], [other]]
  t.mock.method(globalThis, 'fetch', async () => {
    const records = responses.shift()
    return Response.json({ status: responses.length ? 'pending' : 'ready', records }, { headers: { 'Retry-After': '1' } })
  })
  const feed = createMergeFeed()
  feed.setRelease(release, 'first')
  let state
  const stop = feed.subscribe(update => { state = update })
  await nextTurn()
  for (const expected of [[4, 3], [4, 3], [4]]) {
    t.mock.timers.tick(1000)
    await nextTurn()
    assert.deepEqual(state.records.map(pr => pr.number), expected)
  }
  assert.equal(state.status, 'ready')
  stop()
})

test('unchanged merge progress retains the current rows without notifying the view again', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1000 })
  const progress = 'test-progress'
  const status = { status: 202, headers: { 'Retry-After': '2', 'X-Release-Progress': progress } }
  const fetcher = t.mock.method(globalThis, 'fetch', async (_url, { headers }) => {
    if (headers['If-Release-Progress']) {
      assert.equal(headers['If-Release-Progress'], progress)
      return Response.json({ status: 'pending', unchanged: true }, status)
    }
    return Response.json({ status: 'pending', records: [record] }, status)
  })
  const feed = createMergeFeed()
  feed.setRelease(release, 'first')
  const changes = []
  const stop = feed.subscribe(state => changes.push(state))
  await nextTurn()
  t.mock.timers.tick(2000)
  await nextTurn()
  t.mock.timers.tick(2000)
  await nextTurn()
  assert.equal(fetcher.mock.callCount(), 3)
  assert.deepEqual(changes.map(state => state.status), ['loading', 'pending'])
  assert.deepEqual(changes.at(-1).records, [record])
  stop()
})
