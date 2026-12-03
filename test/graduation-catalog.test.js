import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { getGraduationCatalog } from '../src/graduation-catalog.js'

const repository = 'example/project'
function fixture(t) {
  const sql = new DatabaseSync(':memory:')
  for (const migration of ['0005_graduation_catalog.sql', '0008_graduation_github_cooldown.sql']) {
    sql.exec(readFileSync(new URL('../migrations/' + migration, import.meta.url), 'utf8'))
  }
  t.after(() => sql.close())
  const DB = {
    prepare(query) {
      const statement = sql.prepare(query)
      return { bind: (...params) => ({ first: () => statement.get(...params) || null, run: () => statement.run(...params) }) }
    }
  }
  return { env: { DB, SOURCE_REPOSITORY: repository }, sql }
}

function release(tag_name, date, attributes = {}) {
  return { tag_name, published_at: date, updated_at: date, ...attributes }
}

test('cold discovery crosses pages, includes historical fixes and handles the initial release', async t => {
  const { env } = fixture(t)
  const records = Array.from({ length: 100 }, (_, i) => release('1.0.' + (99 - i), '2026-01-01'))
  records[0].body = 'Full Changelog: https://github.com/example/project/compare/0.9.1...1.0.99'
  const pages = [records, [
    release('0.9.1', '2025-01-01'), release('0.9.1-fix.1', '2025-01-02'), release('0.9.1-fix2', '2025-01-03'),
    release('0.9.2-rc1', '2025-01-04', { prerelease: true }), release('2.0.0', '2026-01-02', { draft: true })
  ]]
  const requests = []
  const options = { fetch: async input => {
    const url = new URL(input)
    assert.equal(url.pathname, '/repos/example/project/releases')
    assert.equal(url.searchParams.get('per_page'), '100')
    const page = Number(url.searchParams.get('page'))
    requests.push(page)
    return Response.json(pages[page - 1])
  } }
  const catalog = await getGraduationCatalog(env, options)
  assert.deepEqual(requests, [1, 2])
  assert.equal(catalog.releases.length, 103)
  assert.equal(catalog.releases.at(-1).tag, '0.9.1')
  const byTag = new Map(catalog.releases.map(entry => [entry.tag, entry]))
  assert.equal(byTag.get('0.9.1').base, null)
  assert.equal(byTag.get('0.9.1-fix.1').base, '0.9.1')
  assert.equal(byTag.get('0.9.1-fix2').base, '0.9.1-fix.1')
  assert.equal(byTag.get('1.0.0').base, '0.9.1-fix2')
  assert.equal(byTag.get('1.0.99').base, '0.9.1')
  assert.deepEqual(await getGraduationCatalog(env, options), catalog)
  assert.deepEqual(requests, [1, 2])
})

test('failed later pages keep the previous directory, and the next refresh publishes new history', async t => {
  const { env, sql } = fixture(t)
  const initial = release('0.2.1', '2023-05-15')
  const first = await getGraduationCatalog(env, { fetch: async () => Response.json([initial]) })
  sql.exec('UPDATE graduation_release_catalog SET refresh_after=0')
  const additions = Array.from({ length: 100 }, (_, i) => release('0.3.' + i, '2024-05-15'))
  let requests = 0
  const stale = await getGraduationCatalog(env, { fetch: async () => {
    requests++
    return requests === 1 ? Response.json(additions) : new Response(null, { status: 403 })
  } })
  assert.deepEqual(stale, first)
  assert.equal(requests, 2)
  assert.deepEqual(await getGraduationCatalog(env, { cacheOnly: true, fetch: () => assert.fail('cached only') }), first)
  assert.deepEqual(await getGraduationCatalog(env, { fetch: () => assert.fail('retry backoff') }), first)
  const updated = await getGraduationCatalog(env, { refresh: true, fetch: async input =>
    Response.json(new URL(input).searchParams.get('page') === '1' ? additions : [initial]) })
  assert.equal(updated.releases.length, 101)
  assert.ok(updated.releases.some(entry => entry.tag === '0.3.1'))
  assert.deepEqual(await getGraduationCatalog(env, { fetch: () => assert.fail('cached') }), updated)
})

test('concurrent cold visitors share the fill lease and the completed directory', async t => {
  const { env } = fixture(t)
  const initial = release('0.2.1', '2023-05-15')
  const started = Promise.withResolvers()
  const upstream = Promise.withResolvers()
  let calls = 0
  const options = { fetch: () => { calls++; started.resolve(); return upstream.promise } }
  const first = getGraduationCatalog(env, options)
  await started.promise
  for (const refresh of [false, true]) {
    await assert.rejects(getGraduationCatalog(env, { ...options, refresh }), { retryAfter: 2 })
  }
  upstream.resolve(Response.json([initial]))
  const filled = await first
  assert.deepEqual(await getGraduationCatalog(env, options), filled)
  assert.equal(calls, 1)
})

test('cold rate limits persist across visits, honor Retry-After and recover when it expires', async t => {
  const { env } = fixture(t)
  let clock = Date.now()
  t.mock.method(Date, 'now', () => clock)
  let calls = 0
  const options = { fetch: () => {
    calls++
    return calls === 1 ? new Response(null, { status: 403, headers: { 'Retry-After': '90' } })
      : Response.json([release('0.2.1', '2023-05-15')])
  } }
  await assert.rejects(getGraduationCatalog(env, options), { retryAfter: 90 })
  clock += 89000
  await assert.rejects(getGraduationCatalog(env, { ...options, refresh: true }), { retryAfter: 1 })
  assert.equal(calls, 1)
  clock += 1000
  const filled = await getGraduationCatalog(env, options)
  assert.equal(filled.releases[0].tag, '0.2.1')
  assert.equal(calls, 2)
})

test('an abandoned fill lease can be taken over and its late owner cannot overwrite newer data', async t => {
  const { env } = fixture(t)
  let clock = Date.now()
  t.mock.method(Date, 'now', () => clock)
  const started = Promise.withResolvers()
  const stalled = Promise.withResolvers()
  const old = getGraduationCatalog(env, { fetch: () => { started.resolve(); return stalled.promise } })
  await started.promise
  clock += 5 * 60000 + 1
  const fresh = await getGraduationCatalog(env, { fetch: () => Response.json([release('2.0.0', '2026-05-15')]) })
  stalled.resolve(Response.json([release('1.0.0', '2024-05-15')]))
  assert.deepEqual(await old, fresh)
  assert.equal(fresh.releases[0].tag, '2.0.0')
})
