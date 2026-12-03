import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { getGraduationCatalog } from '../src/graduation-catalog.js'
import { graduationGithub } from '../src/graduation-github.js'
import { getGraduationPhoto } from '../src/graduation-history.js'
import { getGraduationMerges } from '../src/graduation-merges.js'

const repository = 'langgenius/dify'
const entry = { tag: '1.1.0', base: '1.0.0', publishedAt: '2026-01-01', updatedAt: '2026-01-01', prs: [] }

test('honors numeric and HTTP-date rate deadlines and classifies limits without retry headers', async t => {
  const now = Date.parse('2026-01-01T00:00:00Z')
  t.mock.method(Date, 'now', () => now)
  const call = response => graduationGithub(repository, 'releases', undefined, () => response)
  const date = new Date(now + 90000).toUTCString()
  await assert.rejects(call(new Response(null, { status: 429 })), { status: 429, retryAfter: 60, rateLimited: true })
  await assert.rejects(call(new Response(null, { status: 429, headers: { 'Retry-After': date } })), { retryAfter: 90 })
  await assert.rejects(call(new Response(null, { status: 403, headers: {
    'Retry-After': '60', 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(now / 1000 + 120)
  } })), { retryAfter: 120 })
  await assert.rejects(call(Response.json({ message: 'You have exceeded a secondary rate limit.' }, {
    status: 403, headers: { 'X-RateLimit-Remaining': '712' }
  })), { status: 403, retryAfter: 60, rateLimited: true })
  await assert.rejects(call(Response.json({ message: 'Access not allowed' }, { status: 403 })), error =>
    error.status === 403 && error.rateLimited === undefined && error.retryAfter === undefined)
  await assert.rejects(call(new Response(null, { status: 502 })), error =>
    error.status === 502 && error.rateLimited === undefined && error.retryAfter === 15)
})

test('catalog, different photos, and merge history share upstream cooldown without fetching', async t => {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  for (const name of ['0005_graduation_catalog', '0006_graduation_history', '0007_graduation_merges', '0008_graduation_github_cooldown']) {
    sql.exec(readFileSync(new URL('../migrations/' + name + '.sql', import.meta.url), 'utf8'))
  }
  const DB = { prepare: query => ({ bind: (...args) => ({
    first: () => sql.prepare(query).get(...args) || null,
    run: () => sql.prepare(query).run(...args)
  }) }) }
  const env = { DB, SOURCE_REPOSITORY: repository }
  let clock = Date.now(), calls = 0
  t.mock.method(Date, 'now', () => clock)
  const options = { fetch: () => {
    calls++
    return new Response(null, { status: 429 })
  } }
  await assert.rejects(getGraduationCatalog(env, options), { retryAfter: 60 })
  const other = { ...entry, tag: '1.2.0', base: '1.1.0' }
  for (const release of [entry, other]) {
    assert.deepEqual(await getGraduationPhoto(env, release, { ...options, cacheOnly: true }), { status: 'pending', retryAfter: 60 })
    await assert.rejects(getGraduationPhoto(env, release, options), { retryAfter: 60 })
  }
  const photo = { status: 'ready', entry, snapshot: {
    repository, tag: entry.tag, baseSha: '1'.repeat(40), headSha: '2'.repeat(40), totalCommits: 1
  } }
  const pendingMerges = { status: 'pending', records: [], retryAfter: 60 }
  assert.deepEqual(await getGraduationMerges(env, entry, { ...options, cacheOnly: true, photo }), pendingMerges)
  assert.deepEqual(await getGraduationMerges(env, entry, { ...options, photo }), pendingMerges)
  assert.equal(calls, 1)
  clock += 60000
  const releases = [{ tag_name: entry.tag, published_at: entry.publishedAt, updated_at: entry.updatedAt }]
  const catalog = await getGraduationCatalog(env, { fetch: () => { calls++; return Response.json(releases) } })
  assert.equal(catalog.releases[0].tag, entry.tag)
  assert.equal(calls, 2)
})
