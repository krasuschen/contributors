import { validPreparedPhoto } from '../src/graduation-assets.js'
import { addCommits, createTally } from '../src/graduation-compare.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { getGraduationPhoto } from '../src/graduation-history.js'

const repository = 'langgenius/dify'
const release = { tag: '0.5.0', base: '0.4.0', publishedAt: '2024-01-01', updatedAt: '2024-01-02' }
const sha = n => n.toString(16).padStart(40, '0')

function setup(t, total = 4) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const migration of ['0004_release_photos.sql', '0006_graduation_history.sql', '0008_graduation_github_cooldown.sql']) {
    db.exec(readFileSync(new URL('../migrations/' + migration, import.meta.url), 'utf8'))
  }
  const env = {
    GITHUB_TOKEN: 'test',
    DB: {
      prepare(sql) {
        const stmt = db.prepare(sql)
        return { bind: (...params) => ({
          first: () => stmt.get(...params) || null,
          run: () => stmt.run(...params)
        }) }
      },
      batch(statements) {
        db.exec('BEGIN')
        try {
          for (const stmt of statements) stmt.run()
          db.exec('COMMIT')
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
      }
    }
  }
  const calls = []
  const signals = []
  const upstream = { base: sha(1001), head: sha(1002), pr: 14 }
  async function fetch(input, init) {
    const url = new URL(input)
    const path = url.pathname.slice(('/repos/' + repository + '/').length)
    calls.push(path + url.search)
    signals.push(init.signal)
    assert.equal(init.headers.Authorization, 'Bearer test')
    assert.equal(init.redirect, 'manual')
    assert.equal(url.hostname, 'api.github.com')
    if (upstream.error) return new Response('', { status: 403, headers: { 'Retry-After': '90' } })
    if (path.startsWith('releases/tags/')) {
      assert.equal(init.headers.Accept, 'application/vnd.github.full+json')
      return Response.json({ tag_name: release.tag, body_html: '<a href="https://github.com/langgenius/dify/pull/' + upstream.pr + '">PR</a>' })
    }
    if (path.startsWith('commits/')) return new Response(path.slice(8) === release.tag ? upstream.head : upstream.base)
    const first = (Number(url.searchParams.get('page')) - 1) * 100
    if (upstream.timeoutAtPage === first / 100 + 1) throw new DOMException('The request timed out', 'TimeoutError')
    const commits = Array.from({ length: Math.min(100, total - first) }, (_, index) => {
      const n = first + index
      const id = sha(n === upstream.repeatAt ? 0 : n)
      const author = n === 1 ? null : n === 3 ? { type: 'Bot', login: 'renovate[bot]' } : { type: 'User', login: 'Ada' }
      return { sha: id, author, html_url: 'https://github.com/' + repository + '/commit/' + id }
    })
    if (path === 'commits') {
      assert.equal(url.searchParams.get('sha'), upstream.head)
      return Response.json(commits)
    }
    assert.equal(path, 'compare/' + upstream.base + '...' + upstream.head)
    return Response.json({ total_commits: total, commits, files: [] })
  }
  const photo = (entry = release, options) => getGraduationPhoto(env, entry, { fetch, ...options })
  return { db, upstream, calls, photo, signals }
}

test('a historical release renders from GitHub on cold start, stays in D1 and refreshes notes and moved tags', async t => {
  const { db, photo, calls, upstream } = setup(t)
  const result = await photo()
  assert.equal(result.status, 'ready')
  assert.equal(result.snapshot.countedCommits, 2)
  assert.equal(result.snapshot.unattributedCommits, 1)
  assert.equal(result.snapshot.botCommits, 1)
  assert.equal(result.entry.prs[0].number, 14)
  calls.length = 0
  assert.deepEqual(await photo(), result)
  assert.deepEqual(calls, [])

  // The daily boundary check avoids repeating a completed comparison if both refs are unchanged.
  db.exec('UPDATE graduation_history_photos SET checked_at=0')
  assert.deepEqual(await photo(), result)
  assert.deepEqual(calls.sort(), ['commits/0.4.0', 'commits/0.5.0'])
  upstream.pr = 25
  calls.length = 0
  const edit = { ...release, updatedAt: '2024-01-03' }
  assert.equal((await photo(edit)).entry.prs[0].number, 25)
  assert.ok(!calls.some(path => path.startsWith('compare/')))

  db.exec('UPDATE graduation_history_photos SET checked_at=0')
  upstream.head = sha(1003)
  assert.equal((await photo(edit)).snapshot.headSha, sha(1003))
  assert.ok(calls.some(path => path.startsWith('compare/')))
})

test('the earliest release walks paginated history by frozen SHA and resumes a large photo from D1', async t => {
  const { photo, calls, db } = setup(t, 300)
  const first = { ...release, base: null }
  assert.equal((await photo(first)).status, 'pending')
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM graduation_history_seen').get().c, 300)
  assert.ok(!calls.some(path => path.startsWith('compare/')))
  const result = await photo(first)
  assert.equal(result.status, 'ready')
  assert.equal(result.snapshot.baseSha, null)
  assert.equal(result.snapshot.totalCommits, 300)
  assert.equal(result.snapshot.countedCommits, 298)
  assert.equal(result.snapshot.compareUrl, 'https://github.com/langgenius/dify/commits/0.5.0')
  assert.deepEqual(calls.filter(path => path.startsWith('commits?')).map(path => path.split('page=').at(-1)), ['1', '2', '3', '4'])
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM graduation_history_seen').get().c, 0)
})

test('rate limits keep a resumable comparison and duplicate SHAs cannot double-count an author', async t => {
  const { db, photo, calls, upstream } = setup(t, 307)
  assert.equal((await photo()).status, 'pending')
  upstream.error = true
  await assert.rejects(photo(), error => error.retryAfter === 90)
  const before = calls.length
  await assert.rejects(photo(), error => error.retryAfter >= 89)
  assert.equal(calls.length, before)
  db.exec('UPDATE graduation_history_photos SET locked_until=0; DELETE FROM graduation_github_cooldown')
  upstream.error = false
  upstream.repeatAt = 304
  await assert.rejects(photo(), /Repeated release commit/)
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM graduation_history_seen').get().c, 0)
  assert.equal(db.prepare('SELECT result FROM graduation_history_photos').get().result, null)
  upstream.repeatAt = undefined
  assert.equal((await photo()).status, 'pending')
  assert.equal((await photo()).snapshot.totalCommits, 307)
})

test('an existing SHA-pinned published photo is reused on upgrade', async t => {
  const { db, photo, calls } = setup(t)
  const result = await photo()
  const { baseSha, headSha } = result.snapshot
  const path = 'data/release-photo-' + release.tag + '-' + baseSha + '-' + headSha + '.json'
  db.prepare('INSERT INTO graduation_photo_assets VALUES(?,?,?,1)').run(repository, path, JSON.stringify(result.snapshot))
  db.exec('DELETE FROM graduation_history_photos')
  calls.length = 0
  assert.deepEqual(await photo(), result)
  assert.ok(!calls.some(path => path.startsWith('compare/')))
})

test('a concurrent request waits for the owner without issuing a second upstream lookup', async t => {
  const { db, calls, photo } = setup(t)
  db.prepare('INSERT INTO graduation_history_photos(repository,tag,owner,locked_until) VALUES (?,?,?,?)')
    .run(repository, release.tag, 'another', Date.now() + 60000)
  assert.deepEqual(await photo(), { status: 'pending' })
  assert.deepEqual(calls, [])
})

test('a timed-out page retains successful pages and their SHAs from the same batch', async t => {
  const { db, photo, calls, upstream, signals } = setup(t, 207)
  let clock = Date.now()
  t.mock.method(Date, 'now', () => clock)
  upstream.timeoutAtPage = 2
  await assert.rejects(photo(), { retryAfter: 15 })
  assert.equal(new Set(signals).size, 1)
  assert.equal(JSON.parse(db.prepare('SELECT progress FROM graduation_history_photos').get().progress).page, 2)
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM graduation_history_seen').get().c, 100)
  assert.deepEqual(await photo(release, { cacheOnly: true }), { status: 'pending', retryAfter: 15 })
  clock += 15000
  upstream.timeoutAtPage = undefined
  const result = await photo()
  assert.equal(result.snapshot.totalCommits, 207)
  assert.deepEqual(calls.filter(path => path.startsWith('compare/')).map(path => path.split('page=').at(-1)), ['1', '2', '2', '3'])
})

test('cache-only photo requests return stale same-range data and report refresh eligibility', async t => {
  const { db, photo, calls } = setup(t)
  const result = await photo()
  db.exec('UPDATE graduation_history_photos SET checked_at=0')
  calls.length = 0
  const updated = { ...release, updatedAt: '2024-01-03' }
  assert.deepEqual(await photo(updated, { cacheOnly: true }), { ...result, verifiedAt: 0, stale: true, needsRefresh: true })
  assert.deepEqual(await photo({ ...updated, base: '0.3.0' }, { cacheOnly: true }), { status: 'pending', retryAfter: 2 })
  assert.deepEqual(calls, [])
})

test('resumed attribution follows an account across renames and separates a reused handle', () => {
  const tally = createTally({ countedCommits: 3, contributors: [
    { login: 'early', count: 2, url: 'commit1' }, { login: 'late', count: 1, url: 'commit1' }
  ] })
  const authors = [{ login: 'early', id: 42 }, { login: 'late', id: 42 }, { login: 'early', id: 77 }]
  const commits = authors.map((author, index) => ({ sha: String(index).padStart(40, '0'), html_url: 'commit2', author: { ...author, type: 'User' } }))
  addCommits(tally, commits, () => {})
  const resumed = createTally({ ...tally, contributors: [...tally.contributors.values()] })
  assert.deepEqual([...resumed.contributors.values()].map(({ githubId, login, count }) => [githubId, login, count]), [
    ['42', 'late', 5], ['77', 'early', 1]
  ])
})

test('prepared photos distinguish reused handles by account ID and accept old handle-only snapshots', async t => {
  const { photo } = setup(t)
  const { entry, snapshot } = await photo()
  const member = { ...snapshot.contributors[0], count: 1 }
  const pair = (first, second) => ({ ...snapshot, contributors: [{ ...member, ...first }, { ...member, ...second }] })
  assert.ok(validPreparedPhoto(snapshot, repository, entry))
  assert.ok(validPreparedPhoto(pair({ githubId: '42' }, { githubId: '77' }), repository, entry))
  assert.equal(validPreparedPhoto(pair({ githubId: '42' }, { login: 'new-login', githubId: '42' }), repository, entry), false)
  assert.equal(validPreparedPhoto(pair({}, { githubId: '77' }), repository, entry), false)
})
