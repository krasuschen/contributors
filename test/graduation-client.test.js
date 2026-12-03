import assert from 'node:assert/strict'
import test from 'node:test'
import { loadPublicClaims } from '../src/public-claims.js'
import { initial } from '../src/selection.js'
import {
  createGraduationSnapshotLoader, loadGraduationManifest, loadGraduationSnapshot, observeGraduationManifest, resolveGraduationRelease
} from '../src/graduation-data.js'

const repository = 'example/project'
const older = { tag: '1.0.0', base: '0.9.0', publishedAt: '2025-01-01' }
const latest = { tag: '1.0.1', base: '1.0.0', publishedAt: '2025-02-01' }

test('follows the newest release, opens historical pins and never substitutes a missing tag', () => {
  const releases = [latest, older]
  assert.equal(resolveGraduationRelease(releases, null), latest)
  assert.equal(resolveGraduationRelease(releases, older.tag), older)
  assert.equal(resolveGraduationRelease(releases, 'v1.0.0'), older)
  assert.equal(resolveGraduationRelease(releases, 'unknown'), undefined)
})

test('checks visible tabs every 15 minutes and coalesces focus, visibility and in-flight refreshes', async t => {
  const doc = new EventTarget()
  const browser = new EventTarget()
  let interval, clock = 0, requests = 0, finish
  browser.setInterval = (callback, ms) => { assert.equal(ms, 900_000); interval = callback }
  t.mock.method(Date, 'now', () => clock)
  const refresh = observeGraduationManifest(async () => {
    requests++
    await new Promise(resolve => { finish = resolve })
  }, doc, browser)
  const first = refresh()
  clock += 900_000
  browser.dispatchEvent(new Event('focus'))
  assert.equal(requests, 1)
  finish()
  await first
  doc.hidden = true
  interval()
  assert.equal(requests, 1)
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  browser.dispatchEvent(new Event('focus'))
  assert.equal(requests, 2)
  finish()
  await new Promise(resolve => setImmediate(resolve))
  clock += 1000
  browser.dispatchEvent(new Event('focus'))
  assert.equal(requests, 2)
  clock += 900_000
  interval()
  assert.equal(requests, 3)
  finish()
})

function ready(entry) {
  const repoUrl = 'https://github.com/' + repository
  const compareUrl = entry.base === null ? repoUrl + '/commits/' + entry.tag : repoUrl + '/compare/' + entry.base + '...' + entry.tag
  return {
    status: 'ready', entry: { ...entry, prs: [] },
    snapshot: { repository, tag: entry.tag, base: entry.base, compareUrl, countedCommits: 0, totalCommits: 0,
      unattributedCommits: 0, botCommits: 0, contributors: [] }
  }
}

function serve(t, handler) {
  globalThis.document = { baseURI: 'https://plaza.example/sub/graduation.html' }
  t.after(() => { delete globalThis.document })
  t.mock.method(globalThis, 'fetch', handler)
}

test('the public roster restores older published looks and isolates malformed claims', async t => {
  const url = new URL('https://plaza.example/api/claims')
  const profile = 'https://plaza.example/figures/owner'
  const controller = new AbortController()
  const fetcher = t.mock.method(globalThis, 'fetch', (input, options) => {
    assert.equal(input, url)
    assert.equal(options.signal, controller.signal)
    return Response.json([
      { login: 'Owner', figure: { hair: 3 }, url: profile },
      null, { login: 'broken', figure: null }, { login: '', figure: {} }
    ])
  })
  assert.deepEqual(await loadPublicClaims(url, controller.signal), [
    { login: 'Owner', figure: { ...initial, hair: 3 }, url: profile }
  ])
  fetcher.mock.mockImplementation(() => Response.json({ error: 'unavailable' }, { status: 503 }))
  await assert.rejects(loadPublicClaims(url), /unavailable/)
})

test('reads the full runtime catalog and fetches historical and first releases directly from the Worker', async t => {
  const first = { tag: '0.2.1', base: null, publishedAt: '2023-01-01' }
  const fix = { ...older, tag: '1.0.0-fix.1' }
  const urls = []
  serve(t, async (url, options) => {
    urls.push(url.pathname)
    assert.equal(url.origin, 'https://plaza.example')
    assert.equal(options.cache, 'no-cache')
    return Response.json(url.pathname.endsWith('/releases') ? { repository, releases: [first, fix, latest] }
      : ready(url.pathname.endsWith(first.tag) ? first : fix))
  })
  assert.deepEqual((await loadGraduationManifest()).releases, [latest, fix, first])
  const { signal } = new AbortController()
  assert.deepEqual(await loadGraduationSnapshot(fix, repository, signal), ready(fix))
  assert.deepEqual(await loadGraduationSnapshot(first, repository, signal), ready(first))
  assert.deepEqual(urls, ['/api/graduation/releases', '/api/graduation/releases/1.0.0-fix.1', '/api/graduation/releases/0.2.1'])
})

test('recognizes a static preview that serves HTML instead of the release API', async t => {
  serve(t, () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
  await assert.rejects(loadGraduationManifest(), { missingApi: true })
})

test('keeps partial release history navigable under a server cooldown', async t => {
  serve(t, () => Response.json({ repository, releases: [older, latest] }, { status: 202, headers: { 'Retry-After': '1080' } }))
  assert.deepEqual(await loadGraduationManifest(), { repository, releases: [latest, older], complete: false, retryAfter: 1080 })
})

test('resumes pending work after Retry-After and rejects a mismatched photo', async t => {
  let read = 0
  const responses = [
    Response.json({ status: 'pending' }, { status: 202, headers: { 'Retry-After': '1' } }),
    Response.json(ready(older)), Response.json(ready(latest))
  ]
  serve(t, () => responses[read++])
  const { signal } = new AbortController()
  let notified = 0
  assert.deepEqual(await loadGraduationSnapshot(older, repository, signal, () => { notified++ }), ready(older))
  assert.equal(notified, 1)
  await assert.rejects(loadGraduationSnapshot(older, repository, signal), /Invalid release photo/)
})

test('switching away cancels pending polls immediately', async t => {
  let requests = 0
  serve(t, () => {
    requests++
    return Response.json({ status: 'pending' }, { status: 202, headers: { 'Retry-After': '300' } })
  })
  const controller = new AbortController()
  const job = loadGraduationSnapshot(older, repository, controller.signal, () => {
    queueMicrotask(() => controller.abort())
  })
  await assert.rejects(job, { name: 'AbortError' })
  assert.equal(requests, 1)
})

test('waits for the server cooldown on a GitHub rate limit and allows switching away', async t => {
  serve(t, () => new Response(null, { status: 503, headers: { 'Retry-After': '60' } }))
  const controller = new AbortController()
  let retry
  const job = loadGraduationSnapshot(older, repository, controller.signal, seconds => {
    retry = seconds
    controller.abort()
  })
  await assert.rejects(job, { name: 'AbortError' })
  assert.equal(retry, 60)
})

test('a busy cold catalog automatically retries and a manual refresh replaces the pending timer', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let requests = 0
  const available = { repository, releases: [latest] }
  serve(t, () => {
    requests++
    return requests % 2 === 1
      ? Response.json({ error: 'graduationUnavailable' }, { status: 503, headers: { 'Retry-After': '2' } })
      : Response.json(available)
  })
  let loaded
  const browser = new EventTarget()
  browser.setInterval = () => {}
  const refresh = observeGraduationManifest(async () => {
    try { loaded = await loadGraduationManifest() } catch (error) { return error.retryAfter }
  }, new EventTarget(), browser)
  await refresh()
  assert.equal(requests, 1)
  t.mock.timers.tick(1999)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(requests, 1)
  t.mock.timers.tick(1)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(requests, 2)
  assert.deepEqual(loaded, available)

  await refresh() // Another 503 schedules a fresh retry.
  await refresh() // A manual click succeeds first.
  assert.equal(requests, 4)
  t.mock.timers.tick(2000)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(requests, 4)
})


test('neighboring Release views reuse only recent snapshots of the same catalog revision', async t => {
  let reads = 0, clock = 1_000
  const revision = { ...latest, updatedAt: latest.publishedAt }
  let entry = revision
  t.mock.method(Date, 'now', () => clock)
  serve(t, () => {
    reads++
    return Response.json(ready(entry))
  })
  const load = createGraduationSnapshotLoader()
  const signal = new AbortController().signal
  await load(revision, repository, signal)
  await load(revision, repository, signal)
  assert.equal(reads, 1)
  entry = { ...revision, updatedAt: '2025-02-02' }
  await load(entry, repository, signal)
  assert.equal(reads, 2)
  clock += 30_001
  await load(entry, repository, signal)
  assert.equal(reads, 3)
  await assert.rejects(load(entry, repository, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(reads, 3)
})
