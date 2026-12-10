import assert from 'node:assert/strict'
import test from 'node:test'
import { createMergeFeed, photoPRsByMember } from '../src/graduation-merge-feed.js'
import { issueLabel, validIssue } from '../src/graduation-issue-links.js'

const release = { repository: 'example/project', tag: '1.0.0', headSha: 'abc' }
const record = { number: 3, title: 'Release', mergedAt: '2025-01-10', url: 'https://github.com/example/project/pull/3' }
const nextTurn = () => new Promise(resolve => setImmediate(resolve))

test('class photo keeps every verified merge per author, newest first', () => {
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
  assert.deepEqual(byMember.map(prs => prs.map(pr => pr.number)), [[2, 32, 7, 98], [8], [], [5], []])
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
  assert.equal(requests.filter(r => r.url.endsWith('/merges')).length, 2)
  assert.ok(requests.slice(2).every(r => r.url.endsWith('/issues?page=1') && r.signal.aborted))
})

test('issue pages enrich playable merges without changing order or admitting unknown PRs', async t => {
  const local = { repository: release.repository, number: 10 }
  const other = { repository: 'another/project', number: 10, title: 'Report from upstream' }
  const second = { ...record, number: 4, url: 'https://github.com/example/project/pull/4' }
  const requests = []
  t.mock.method(globalThis, 'fetch', (url, { signal }) => new Promise(resolve => requests.push({ url, signal, resolve })))
  const feed = createMergeFeed()
  const states = []
  feed.setRelease(release)
  const stop = feed.subscribe(s => states.push(s))
  requests[0].resolve(Response.json({ status: 'ready', records: [
    { ...record, referencedIssues: [local, local, { repository: 'a/..', number: 3 }] }, second
  ] }))
  await nextTurn()
  const base = states.at(-1)
  assert.equal(base.status, 'ready')
  assert.deepEqual(base.records.map(r => [r.number, r.issues]), [[4, undefined], [3, [local]]])
  assert.match(requests[1].url, /\/issues\?page=1$/)
  requests[1].resolve(Response.json({ status: 'ready', records: [
    { number: 3, issues: [local, { ...local, title: 'Local report' }, other, { ...other, number: 0 }] },
    { number: 87, issues: [other] }
  ], nextPage: 2 }))
  await nextTurn()
  const first = states.at(-1)
  assert.equal(first.records[0], base.records[0])
  assert.deepEqual(first.records[1].issues, [{ ...local, title: 'Local report' }, other])
  assert.deepEqual(base.records[1].issues, [local])
  assert.deepEqual(first.records[1].issues.map(issue => issueLabel(issue, release.repository)), ['#10', 'another/project#10'])
  assert.match(requests[2].url, /\/issues\?page=2$/)
  stop()
  assert.ok(requests[2].signal.aborted)
  const leave = feed.subscribe(s => states.push(s))
  assert.match(requests[3].url, /\/issues\?page=2$/)
  requests[2].resolve(Response.json({ status: 'ready', records: [{ number: 4, issues: [local] }], nextPage: null }))
  requests[3].resolve(Response.json({ status: 'ready', records: [{ number: 4, issues: [] }], nextPage: null }))
  await nextTurn()
  assert.deepEqual(states.at(-1).records.map(r => [r.number, r.issues]), [[4, []], [3, first.records[1].issues]])
  assert.equal(requests.length, 4)
  leave()
})

test('optional issue lookups respect Retry-After and a missing route leaves merges ready', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 5000 })
  const responses = [
    Response.json({ status: 'ready', records: [record] }),
    Response.json({ status: 'pending' }, { status: 202, headers: { 'Retry-After': '15' } }),
    new Response(null, { status: 404 })
  ]
  const fetcher = t.mock.method(globalThis, 'fetch', async () => responses.shift())
  const feed = createMergeFeed()
  feed.setRelease(release)
  let last
  const stop = feed.subscribe(s => { last = s })
  await nextTurn()
  assert.equal(fetcher.mock.callCount(), 2)
  stop()
  t.mock.timers.tick(10000)
  const leave = feed.subscribe(s => { last = s })
  t.mock.timers.tick(4999)
  assert.equal(fetcher.mock.callCount(), 2)
  t.mock.timers.tick(1)
  await nextTurn()
  t.mock.timers.tick(90000)
  feed.retry()
  leave()
  feed.subscribe(s => { last = s })()
  assert.equal(fetcher.mock.callCount(), 3)
  assert.equal(last.status, 'ready')
  assert.deepEqual(last.records, [record])
})

test('only positive, repository-scoped GitHub issue numbers become links', () => {
  for (const repository of ['https://github.com/a/b', 'org/..', '-org/repo', 'a/b/c', 'a/b?redirect=1', 'a/b#x']) {
    assert.equal(validIssue({ repository, number: 4 }), false)
  }
  for (const number of [0, -1, '8', 1.1, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(validIssue({ repository: release.repository, number }), false)
  }
  assert.equal(validIssue({ repository: release.repository, number: 4, title: {} }), false)
  assert.equal(validIssue({ repository: 'Example/.github', number: 8 }), true)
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
