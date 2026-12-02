import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { syncGraduationPhotos } from '../src/graduation-sync.js'

const repository = 'langgenius/dify'
const manifestPath = 'data/release-photos.json'

function database(t) {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  sql.exec(readFileSync(new URL('../migrations/0004_release_photos.sql', import.meta.url), 'utf8'))
  return {
    sql,
    prepare(query) {
      const statement = sql.prepare(query)
      return { bind: (...params) => ({
        first: () => statement.get(...params) || null,
        all: () => ({ results: statement.all(...params) }),
        run: () => statement.run(...params)
      }) }
    },
    batch(statements) {
      sql.exec('BEGIN')
      try {
        const result = statements.map(item => item.run())
        sql.exec('COMMIT')
        return result
      } catch (error) {
        sql.exec('ROLLBACK')
        throw error
      }
    }
  }
}

function fixture(t) {
  const db = database(t)
  const requests = []
  const refs = { '0.9.9': '1'.repeat(40), '1.0.0': '2'.repeat(40), '1.0.1': '3'.repeat(40), '1.0.2': '4'.repeat(40) }
  const tags = Object.keys(refs)
  const releases = tags.slice(1).map((tag, index) => ({
    tag_name: tag, published_at: '2025-01-0' + (index + 1) + 'T00:00:00Z',
    body: 'Full Changelog: https://github.com/' + repository + '/compare/' + tags[index] + '...' + tag,
    body_html: '<a href="https://github.com/' + repository + '/pull/12">#12</a>'
  }))
  let failOn
  let duplicate = false
  async function fetch(input, init) {
    const url = new URL(input)
    const path = url.pathname.slice(('/repos/' + repository + '/').length)
    requests.push({ path, page: Number(url.searchParams.get('page')) })
    assert.equal(init.headers.Authorization, 'Bearer test-token')
    assert.equal(url.hostname, 'api.github.com')
    if (path === failOn) return new Response('', { status: 503 })
    if (path === 'releases') return Response.json(releases)
    if (path.startsWith('releases/tags/')) return Response.json(releases.find(r => r.tag_name === path.split('/').at(-1)))
    if (path.startsWith('commits/')) {
      assert.equal(init.headers.Accept, 'application/vnd.github.sha')
      return new Response(refs[path.slice(8)])
    }
    assert.ok(path.startsWith('compare/'))
    const page = Number(url.searchParams.get('page'))
    const big = path.endsWith(refs['1.0.2'])
    const number = big ? 111 : 2
    const offset = (page - 1) * 100
    const commits = Array.from({ length: Math.min(100, number - offset) }, (_, i) => {
      const n = offset + i
      const sha = (duplicate && n === 105 ? 0 : n).toString(16).padStart(40, '0')
      const author = n === 10 ? null : n === 12 ? { type: 'Bot', login: 'renovate[bot]' } :
        { type: 'User', login: n % 3 === 0 ? 'amy' : 'bee' }
      return { sha, author, html_url: 'https://github.com/' + repository + '/commit/' + sha }
    })
    return Response.json({ total_commits: number, commits, files: [{ patch: 'ignored' }] })
  }
  const sync = (options = {}) => syncGraduationPhotos({ DB: db, GITHUB_TOKEN: 'test-token' }, { fetch, ...options })
  const asset = path => {
    const row = db.sql.prepare('SELECT body FROM graduation_photo_assets WHERE repository=? AND path=?').get(repository, path)
    return row ? JSON.parse(row.body) : null
  }
  return { db, refs, requests, sync, asset, setFailure: path => { failOn = path }, duplicate: () => { duplicate = true } }
}

test('hourly ticks resume bounded, pinned pages and publish only a complete D1 directory', async t => {
  const { requests, sync, asset } = fixture(t)
  let done = false
  for (let run = 0; run < 32 && !done; run++) {
    const before = requests.length
    const result = await sync({ maxRequests: 1, resumeOnly: true })
    assert.ok(requests.length - before <= 1)
    done = result.status === 'published'
    if (!done) {
      assert.equal(result.status, 'pending')
      assert.equal(asset(manifestPath), null)
    }
  }
  assert.ok(done)
  const manifest = asset(manifestPath)
  assert.deepEqual(manifest.releases.map(e => e.tag), ['1.0.2', '1.0.1', '1.0.0'])
  const data = asset(manifest.releases[0].snapshot)
  assert.deepEqual([data.totalCommits, data.countedCommits, data.botCommits, data.unattributedCommits], [111,109,1,1])
  assert.deepEqual(data.contributors.map(c => c.login), ['bee','amy'])
  assert.equal(data.contributors.reduce((sum, c) => sum + c.count, 0), 109)
  for (const entry of manifest.releases) assert.equal(asset(entry.snapshot).tag, entry.tag)
  assert.equal(requests.filter(r => r.path.startsWith('compare/')).length, 4)
  requests.length = 0
  assert.equal((await sync({ resumeOnly: true })).status, 'unchanged')
  assert.equal(requests.length, 0)
  assert.equal((await sync()).status, 'unchanged')
  assert.ok(requests.some(r => r.path.startsWith('commits/')))
  assert.ok(!requests.some(r => r.path.startsWith('compare/')))
})

test('rate failures retain the published range, a moved tag keeps its previous immutable edition', async t => {
  const { sync, asset, refs, setFailure } = fixture(t)
  assert.equal((await sync()).status, 'published')
  const old = asset(manifestPath)
  refs['1.0.2'] = 'a'.repeat(40)
  setFailure('compare/' + refs['1.0.1'] + '...' + refs['1.0.2'])
  await assert.rejects(sync(), /503/)
  assert.deepEqual(asset(manifestPath), old)
  setFailure(undefined)
  assert.equal((await sync({ resumeOnly: true })).status, 'published')
  const current = asset(manifestPath)
  assert.notEqual(old.releases[0].snapshot, current.releases[0].snapshot)
  assert.equal(asset(current.releases[0].snapshot).headSha, refs['1.0.2'])
  assert.equal(asset(old.releases[0].snapshot).headSha, '4'.repeat(40))
})

test('repeated SHAs cannot silently inflate a resumed snapshot', async t => {
  const { sync, asset, duplicate } = fixture(t)
  duplicate()
  await assert.rejects(async () => {
    for (let i = 0; i < 20; i++) await sync({ maxRequests: 1 })
  }, /UNIQUE constraint/)
  assert.equal(asset(manifestPath), null)
})

test('a second cron does not race an active lease', async t => {
  const { db, sync, requests } = fixture(t)
  db.sql.prepare('INSERT INTO graduation_photo_sync VALUES (?,?,?,NULL)').run(repository, 'other', Date.now() + 60000)
  assert.equal((await sync()).status, 'busy')
  assert.equal(requests.length, 0)
})
