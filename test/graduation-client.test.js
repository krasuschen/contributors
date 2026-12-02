import assert from 'node:assert/strict'
import test from 'node:test'
import {
  graduationDataPath, loadGraduationManifest, loadGraduationSnapshot, observeGraduationManifest, resolveGraduationRelease
} from '../src/graduation-data.js'

const repository = 'example/project'
const older = { tag: '1.0.0', base: '0.9.0', publishedAt: '2025-01-01' }
const latest = { tag: '1.0.1', base: '1.0.0', publishedAt: '2025-02-01' }

test('follows the newest release, keeps explicit pins and recognizes links with a v prefix', () => {
  const visited = new Map([[older.tag, older]])
  const releases = [latest]
  assert.equal(resolveGraduationRelease(releases, null, visited), latest)
  assert.equal(resolveGraduationRelease(releases, older.tag, visited), older)
  assert.equal(resolveGraduationRelease(releases, 'v1.0.1', visited), latest)
  assert.equal(resolveGraduationRelease(releases, 'unknown', visited), latest)
  const revision = { ...older, snapshot: graduationDataPath(older.tag, 'a'.repeat(40), 'b'.repeat(40)) }
  assert.equal(resolveGraduationRelease([latest, revision], older.tag, visited), revision)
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

test('loads only deployed assets, revalidates the directory and checks immutable snapshot revisions', async t => {
  const baseURI = 'https://plaza.example/sub/graduation.html'
  const baseSha = 'a'.repeat(40), headSha = 'b'.repeat(40)
  const entry = { ...latest, snapshot: graduationDataPath(latest.tag, baseSha, headSha) }
  const data = { repository, base: entry.base, tag: entry.tag, baseSha, headSha, countedCommits: 0, totalCommits: 0,
    unattributedCommits: 0, botCommits: 0, compareUrl: 'https://github.com/example/project/compare/1.0.0...1.0.1', contributors: [] }
  const seen = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    seen.push([url.href, options.cache])
    return Response.json(url.pathname.endsWith('release-photos.json') ? { repository, releases: [older, entry] } : data)
  })
  globalThis.document = { baseURI }
  t.after(() => { delete globalThis.document })
  const manifest = await loadGraduationManifest()
  assert.deepEqual(manifest.releases, [entry, older])
  const { signal } = new AbortController()
  assert.deepEqual(await loadGraduationSnapshot(entry, repository, signal), data)
  assert.deepEqual(await loadGraduationSnapshot(latest, repository, signal), data)
  assert.deepEqual(seen, [
    [new URL('data/release-photos.json', baseURI).href, 'no-cache'],
    [new URL(entry.snapshot, baseURI).href, 'default'],
    [new URL(graduationDataPath(latest.tag), baseURI).href, 'no-cache']
  ])
  data.headSha = 'c'.repeat(40)
  await assert.rejects(loadGraduationSnapshot(entry, repository, signal), /Invalid release snapshot/)
})
