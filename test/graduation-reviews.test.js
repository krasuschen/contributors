import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { graduationApi } from '../src/graduation-api.js'
import { fetchReviewPage, linkedReviewNumber, reviewLink, roundtableCast, roundtableSeats } from '../src/graduation-roundtable-data.js'

test('review links stay in the selected release and language and reject invalid PR numbers', () => {
  const page = new URL('https://plaza.example/graduation.html?lang=ja&scene=premiere')
  const link = reviewLink(page, '1.0.0', 14412)
  assert.equal(link.origin + link.pathname, page.origin + page.pathname)
  assert.equal(link.searchParams.get('release'), '1.0.0')
  assert.equal(link.searchParams.get('lang'), 'ja')
  assert.equal(link.searchParams.get('scene'), 'premiere')
  assert.equal(linkedReviewNumber(link), 14412)
  assert.equal(linkedReviewNumber(page), null)
  for (const value of ['0', '14412x', '4.1', '-2', '1e3', '9007199254740992']) {
    link.searchParams.set('review', value)
    assert.equal(linkedReviewNumber(link), null)
  }
})

const repository = 'langgenius/dify'
const release = { tag: '1.0.0', base: null, updatedAt: '2025-02-28', publishedAt: '2025-02-28' }
const merge = { number: 451, author: 'dev', authorId: '22', title: 'Plugin registry', mergeSha: 'a'.repeat(40) }
const submitted = (id, login = 'reviewer') => ({ id, user: { id: 77, login }, state: 'COMMENTED',
  submitted_at: '2025-02-25T00:00:00Z', body_text: 'Review #' + id })

function cache(t, upstream) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const migration of ['0005_graduation_catalog', '0006_graduation_history', '0007_graduation_merges',
    '0008_graduation_github_cooldown', '0009_graduation_reviews', '0010_graduation_merge_members']) {
    db.exec(readFileSync(new URL('../migrations/' + migration + '.sql', import.meta.url), 'utf8'))
  }
  db.prepare('INSERT INTO graduation_release_catalog(repository,body,refresh_after) VALUES(?,?,?)')
    .run(repository, JSON.stringify({ repository, releases: [release] }), Date.now() + 860000)
  const snapshot = { tag: release.tag, repository, baseSha: null, headSha: merge.mergeSha }
  db.prepare('INSERT INTO graduation_history_photos(repository,tag,result,checked_at) VALUES(?,?,?,?)')
    .run(repository, release.tag, JSON.stringify({ entry: release, snapshot }), Date.now())
  db.prepare('INSERT INTO graduation_merge_history(repository,tag,revision,records) VALUES(?,?,?,?)')
    .run(repository, release.tag, JSON.stringify([null, merge.mergeSha, release.updatedAt]), JSON.stringify([merge]))
  t.mock.method(globalThis, 'fetch', upstream)
  const env = { DB: { prepare: query => ({ bind: (...args) => ({
    first: () => db.prepare(query).get(...args) || null,
    run: () => db.prepare(query).run(...args)
  }) }) } }
  const path = 'https://example.org/api/graduation/releases/1.0.0/merges/'
  const request = (number, page, method, ctx) =>
    graduationApi(new Request(path + number + '/reviews?page=' + page, { method }), env, ctx)
  async function load(number = 451, page = '1', method = 'GET') {
    let work
    const response = await request(number, page, method, { waitUntil(job) { work = job } })
    if (!work) return response
    await work
    return request(number, page, method)
  }
  return { db, load, request, env }
}

test('only verified PRs and reachable pages fetch reviews, and read-through caches cover empty pages', async t => {
  const seen = []
  const { db, load } = cache(t, (input, { headers }) => {
    assert.ok(headers.Accept.includes('text+json'))
    const url = new URL(input)
    assert.equal(url.pathname, '/repos/langgenius/dify/pulls/451/reviews')
    const page = Number(url.searchParams.get('page'))
    seen.push(page)
    if (page === 2) return Response.json([])
    const rows = Array.from({ length: 100 }, (_, i) => submitted(i + 1))
    rows[0] = { ...rows[0], state: 'PENDING' }
    rows[1] = { ...rows[1], user: null, body_text: 'A'.repeat(900) }
    return Response.json(rows)
  })
  for (const [number, page] of [[99, 1], ['-1', 1], [451, '1.5'], [451, 9999], [451, 2], [451, 0]]) {
    assert.equal((await load(number, page)).status, 404)
  }
  assert.equal((await load(451, 1, 'POST')).status, 405)
  assert.deepEqual(seen, [])
  const data = await (await load()).json()
  assert.equal(data.reviews.length, 99)
  assert.equal(data.reviews[0].login, null)
  assert.equal(data.reviews[0].excerpt.length, 600)
  assert.equal(data.reviews[1].githubId, '77')
  assert.equal(data.nextPage, 2)
  assert.deepEqual(await (await load(451, 2)).json(), { status: 'ready', nextPage: null, reviews: [] })
  assert.deepEqual(await (await load()).json(), data)
  assert.equal((await load(451, 3)).status, 404)
  assert.deepEqual(seen, [1, 2])
  db.exec('UPDATE graduation_review_pages SET fresh_until=0 WHERE page=1')
  await load()
  assert.deepEqual(seen, [1, 2, 1])
})

test('review routes verify prepared release boundaries and fill cold pages in the background', async t => {
  let calls = 0
  const { db, request, env } = cache(t, input => {
    calls++
    assert.match(input, /pulls\/451\/reviews/)
    return Response.json([submitted(1)])
  })
  const entry = { ...release, base: '0.9.0', prs: [] }
  const snapshot = {
    repository, tag: entry.tag, base: entry.base, baseSha: 'b'.repeat(40), headSha: merge.mergeSha,
    compareUrl: 'https://github.com/' + repository + '/compare/0.9.0...1.0.0',
    totalCommits: 1, countedCommits: 0, botCommits: 1, unattributedCommits: 0, contributors: []
  }
  db.exec('DELETE FROM graduation_release_catalog; DELETE FROM graduation_history_photos')
  db.prepare('UPDATE graduation_merge_history SET revision=?').run(JSON.stringify([snapshot.baseSha, snapshot.headSha, entry.updatedAt]))
  const files = {
    '/data/release-directory.json': { repository, releases: [entry] },
    '/data/release-photos.json': { repository, releases: [entry] },
    '/data/release-photo-1.0.0.json': snapshot
  }
  env.ASSETS = { fetch: ({ url }) => Response.json(files[new URL(url).pathname]) }
  const jobs = []
  const ctx = { waitUntil: job => jobs.push(job) }
  assert.equal((await request(451, 1, 'HEAD', ctx)).status, 202)
  assert.deepEqual(jobs, [])
  assert.equal(calls, 0)
  assert.equal((await request(451, 1, 'GET', ctx)).status, 202)
  assert.equal(jobs.length, 1)
  await jobs[0]
  const cached = await request(451, 1, 'GET', ctx)
  assert.equal(cached.status, 200)
  assert.equal((await cached.json()).reviews[0].id, 1)
  assert.equal(calls, 1)
  assert.equal(jobs.length, 1)
})

test('a live page lease coalesces visitors and a rate limit persists until the retry window', async t => {
  let resolve, calls = 0
  const { db, load } = cache(t, () => {
    calls++
    if (calls === 1) return new Promise(done => { resolve = done })
    return Response.json([submitted(1)])
  })
  const first = load()
  await new Promise(done => setImmediate(done))
  const other = await load()
  assert.equal(other.status, 202)
  assert.equal(other.headers.get('Retry-After'), '2')
  resolve(new Response(null, { status: 403, headers: { 'Retry-After': '120' } }))
  assert.equal((await first).headers.get('Retry-After'), '120')
  const cooldown = await load()
  assert.equal(cooldown.status, 202)
  assert.ok(Number(cooldown.headers.get('Retry-After')) >= 119)
  assert.equal(calls, 1)
  // Expiring only the page lease cannot bypass the repository-wide GitHub deadline.
  db.exec('UPDATE graduation_review_pages SET locked_until=0')
  assert.ok(Number((await load()).headers.get('Retry-After')) >= 119)
  assert.equal(calls, 1)
  db.exec('DELETE FROM graduation_github_cooldown')
  assert.equal((await load()).status, 200)
  assert.equal(calls, 2)
})

test('the table seats actual participants in submission order and preserves repeated reviews, renames and missing accounts', () => {
  const at = '2025-02-27T10:00:00Z'
  const item = (id, login, githubId, submittedAt = at) => ({ id, login, githubId, submittedAt })
  const cast = roundtableCast(merge, [
    item(2, 'bob', '23'), item(5, 'old-dev', '22'), item(1, 'alice', '9', '2025-02-26T10:00:00Z'),
    item(6, 'bob', '123'), item(4, null, null), item(3, 'renamed-bob', '23')
  ])
  assert.deepEqual(cast.reviews.map(r => r.id), [1, 2, 3, 4, 5, 6])
  assert.equal(cast.reviews[4].person, cast.author)
  assert.equal(cast.reviews[1].person, cast.reviews[2].person)
  assert.notEqual(cast.reviews[1].person, cast.reviews[5].person)
  assert.equal(cast.people.length, 5)
  assert.deepEqual(roundtableSeats(cast, -1), [cast.author])
  assert.deepEqual(roundtableSeats(cast, 0), [cast.author, cast.reviews[0].person])
})

test('review client honors cooldown and rejects invalid submissions or pagination', async t => {
  let response
  t.mock.method(globalThis, 'fetch', input => {
    assert.equal(input, '/api/graduation/releases/1.0.0/merges/451/reviews?page=1')
    return response
  })
  const load = () => fetchReviewPage(release, 451, 1, new AbortController().signal)
  response = new Response(null, { status: 202, headers: { 'Retry-After': '82' } })
  assert.deepEqual(await load(), { pending: true, retryAfter: 82 })
  response = Response.json({ status: 'ready', reviews: [], nextPage: 30 })
  await assert.rejects(load, /Invalid review page/)
  response = Response.json({ status: 'ready', reviews: [{ login: 'sam', id: 1, state: 'APPROVED' }], nextPage: null })
  await assert.rejects(load, /Invalid review page/)
})

test('a transient refresh failure serves saved reviews during cooldown, respects the stale horizon, and refreshes edits', async t => {
  let calls = 0, mode = 'first'
  const { db, load } = cache(t, () => {
    calls++
    if (mode === 'rate') return new Response(null, { status: 429, headers: { 'Retry-After': '240' } })
    if (mode === 'upstream') return new Response(null, { status: 502 })
    return Response.json([{ ...submitted(42), body_text: mode }])
  })
  assert.equal((await (await load()).json()).reviews[0].excerpt, 'first')
  const expire = db.prepare('UPDATE graduation_review_pages SET fresh_until=?,locked_until=0')
  expire.run(Date.now() - 1000)
  mode = 'rate'
  let data = await (await load()).json()
  assert.equal(data.stale, true)
  assert.equal(data.reviews[0].excerpt, 'first')
  assert.equal((await load()).status, 200)
  assert.equal(calls, 2)
  db.exec('DELETE FROM graduation_github_cooldown')
  mode = 'upstream'
  expire.run(Date.now() - 1000)
  data = await (await load()).json()
  assert.equal(data.stale, true)
  expire.run(Date.now() - 7 * 86400000)
  assert.equal((await load()).status, 202)
  assert.equal(calls, 4)
  mode = 'edited'
  expire.run(Date.now() - 7 * 86400000)
  data = await (await load()).json()
  assert.equal(data.reviews[0].excerpt, 'edited')
  assert.equal(data.stale, undefined)
})

test('a withdrawn PR invalidates every saved page and an obsolete in-flight page cannot put it back', async t => {
  const rows = Array.from({ length: 100 }, (_, i) => submitted(i + 1))
  let calls = 0, late, removing = false
  const { db, load } = cache(t, input => {
    calls++
    const first = new URL(input).searchParams.get('page') === '1'
    if (!removing) return Response.json(first ? rows : [submitted(101)])
    if (first) return new Response(null, { status: 410 })
    return new Promise(resolve => { late = resolve })
  })
  await load()
  await load(451, 2)
  db.prepare('UPDATE graduation_review_pages SET fresh_until=?').run(Date.now() - 1000)
  removing = true
  const inFlight = load(451, 2)
  await new Promise(done => setImmediate(done))
  assert.equal((await load()).status, 404)
  late(Response.json([submitted(101)]))
  const old = await inFlight
  assert.equal((await old.json()).reviews, undefined)
  assert.deepEqual(db.prepare('SELECT body FROM graduation_review_pages').all().map(r => r.body), [null, null])
  assert.equal((await load()).status, 404)
  assert.equal((await load(451, 2)).status, 404)
  assert.equal(calls, 4)
})

test('a numeric login and another account with that numeric ID have distinct seats', () => {
  const cast = roundtableCast({ author: '42' }, [{ id: 1, login: 'different', githubId: '42', submittedAt: '2025-02-02' }])
  assert.notEqual(cast.author.key, cast.reviews[0].person.key)
  assert.equal(roundtableSeats(cast, 0).length, 2)
})

test('indexed merge membership and a legacy unindexed release both authorize the same review', async t => {
  const { db, load } = cache(t, () => Response.json([submitted(1)]))
  assert.deepEqual(db.prepare('SELECT number FROM graduation_merge_members ORDER BY number').all().map(row => row.number), [0, 451])
  const indexed = await (await load()).json()
  db.exec('DELETE FROM graduation_merge_members')
  assert.deepEqual(await (await load()).json(), indexed)
  db.prepare('UPDATE graduation_merge_history SET records = ?').run(JSON.stringify([]))
  assert.deepEqual(db.prepare('SELECT number FROM graduation_merge_members ORDER BY number').all().map(row => row.number), [0])
  assert.equal((await load()).status, 404)
})
