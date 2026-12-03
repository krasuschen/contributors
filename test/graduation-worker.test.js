import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import worker from '../src/worker.js'

const repository = 'langgenius/dify'
const manifestPath = '/data/release-photos.json'
const legacyPath = '/data/release-photo-1.0.0.json'
const revisionPath = head => '/data/release-photo-1.0.0-' + 'b'.repeat(40) + '-' + head.repeat(40) + '.json'
const request = (path, method = 'GET') => new Request('https://plaza.example' + path, { method })

function environment(t, { live = {}, staged = {}, files = {}, sourceRepository = repository, unavailable = false } = {}) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(readFileSync(new URL('../migrations/0004_release_photos.sql', import.meta.url), 'utf8'))
  const insert = db.prepare('INSERT INTO graduation_photo_assets (repository, path, body, generation) VALUES (?, ?, ?, ?)')
  for (const [path, body] of Object.entries(live)) insert.run(sourceRepository, path.slice(1), JSON.stringify(body), 1)
  for (const [path, body] of Object.entries(staged)) insert.run(sourceRepository, path.slice(1), JSON.stringify(body), null)
  const reads = []
  const assets = []
  const env = {
    SOURCE_REPOSITORY: sourceRepository,
    DB: {
      prepare(sql) {
        return { bind: (repo, path) => ({ first: async () => {
          reads.push(path)
          if (unavailable) throw new Error('D1 unavailable')
          return db.prepare(sql).get(repo, path) || null
        } }) }
      }
    },
    ASSETS: {
      fetch(input) {
        const { pathname } = new URL(input.url)
        assets.push(pathname)
        if (!Object.hasOwn(files, pathname)) return new Response(null, { status: 404 })
        return new Response(input.method === 'HEAD' ? null : JSON.stringify(files[pathname]), {
          headers: { 'Content-Type': 'application/json' }
        })
      }
    }
  }
  return { env, reads, assets }
}

test('live release photos serve the exact manifest and immutable revision for GET and HEAD', async t => {
  const path = revisionPath('a')
  const sourceRepository = 'org/fork'
  const manifest = { repository: sourceRepository, releases: [{ tag: '1.0.0', snapshot: path.slice(1) }] }
  const snapshot = { repository: sourceRepository, tag: '1.0.0', headSha: 'a'.repeat(40) }
  const { env, reads, assets } = environment(t, {
    sourceRepository,
    live: { [manifestPath]: manifest, [path]: snapshot }
  })
  for (const [url, expected] of [[manifestPath, manifest], [path, snapshot]]) {
    const response = await worker.fetch(request(url + '?check=1'), env)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('Content-Type'), /application\/json/)
    const cache = url === manifestPath ? 'no-cache' : 'public, max-age=31536000, immutable'
    assert.equal(response.headers.get('Cache-Control'), cache)
    assert.deepEqual(await response.json(), expected)
    const head = await worker.fetch(request(url, 'HEAD'), env)
    assert.equal(head.status, 200)
    assert.equal(head.headers.get('Cache-Control'), cache)
    assert.equal(await head.text(), '')
  }
  assert.deepEqual(reads, [manifestPath, manifestPath, path, path].map(url => url.slice(1)))
  assert.deepEqual(assets, [])
})

test('release reads fall back to the identical static resource on an empty or unavailable database', async t => {
  const path = revisionPath('a')
  const files = { [manifestPath]: { releases: [] }, [path]: { headSha: 'a'.repeat(40) } }
  for (const unavailable of [false, true]) {
    const { env, assets } = environment(t, { files, unavailable })
    const manifest = await worker.fetch(request(manifestPath), env)
    assert.deepEqual(await manifest.json(), files[manifestPath])
    const head = await worker.fetch(request(path, 'HEAD'), env)
    assert.equal(head.status, 200)
    assert.equal(await head.text(), '')
    assert.deepEqual(assets, [manifestPath, path])
  }
})

test('retagged and legacy clients only receive a snapshot at their requested key', async t => {
  const old = revisionPath('a'), current = revisionPath('d')
  const { env, reads } = environment(t, {
    live: { [legacyPath]: { sha: 'wrong' }, [current]: { sha: 'new' } },
    staged: { [revisionPath('e')]: { sha: 'unpublished' } },
    files: { [legacyPath]: { sha: 'original' }, [old]: { sha: 'older' } }
  })
  assert.deepEqual(await (await worker.fetch(request(legacyPath), env)).json(), { sha: 'original' })
  assert.deepEqual(await (await worker.fetch(request(old), env)).json(), { sha: 'older' })
  assert.deepEqual(await (await worker.fetch(request(current), env)).json(), { sha: 'new' })
  assert.equal((await worker.fetch(request(revisionPath('e')), env)).status, 404)
  assert.ok(!reads.includes(legacyPath.slice(1)))
})

test('graduation routes reject writes and unrelated assets bypass graduation storage', async t => {
  const { env, reads, assets } = environment(t, { files: { '/data/contributions.json': {} } })
  for (const path of [manifestPath, legacyPath, revisionPath('a')]) {
    const response = await worker.fetch(request(path, 'POST'), env)
    assert.equal(response.status, 405)
    assert.equal(response.headers.get('Allow'), 'GET, HEAD')
  }
  assert.equal((await worker.fetch(request('/data/contributions.json'), env)).status, 200)
  assert.deepEqual(reads, [])
  assert.deepEqual(assets, ['/data/contributions.json'])
})

test('scheduled graduation refresh safely skips environments without the D1 binding', async () => {
  await worker.scheduled({ scheduledTime: Date.UTC(2026, 0, 1, 2, 35) }, {})
})

test('the history API lists and serves old releases from D1 without any built assets', async t => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const name of ['0005_graduation_catalog', '0006_graduation_history', '0007_graduation_merges', '0008_graduation_github_cooldown']) {
    db.exec(readFileSync(new URL('../migrations/' + name + '.sql', import.meta.url), 'utf8'))
  }
  const env = {
    DB: { prepare: sql => ({ bind: (...params) => ({ first: () => db.prepare(sql).get(...params) }) }) },
    ASSETS: { fetch: () => assert.fail('runtime history should never fetch a static snapshot') }
  }
  t.mock.method(globalThis, 'fetch', () => assert.fail('fresh D1 entries should not need GitHub'))
  const published = '2023-05-01T00:00:00Z'
  const first = { tag: '0.2.1', base: null, publishedAt: published, updatedAt: published }
  const later = { ...first, tag: '0.3.31-fix1', base: '0.3.31' }
  const catalog = { repository, releases: [later, first] }
  const now = Date.now()
  db.prepare('INSERT INTO graduation_release_catalog(repository, body, checked_at, refresh_after) VALUES (?,?,?,?)')
    .run(repository, JSON.stringify(catalog), now, now + 86400000)
  const headSha = 'f'.repeat(40)
  const result = { entry: { ...first, prs: [] }, snapshot: { repository, tag: first.tag, base: null, baseSha: null, headSha } }
  db.prepare('INSERT INTO graduation_history_photos(repository, tag, result, checked_at) VALUES (?,?,?,?)')
    .run(repository, first.tag, JSON.stringify(result), now)
  db.prepare('INSERT INTO graduation_history_photos(repository, tag, owner, locked_until) VALUES (?,?,?,?)')
    .run(repository, later.tag, 'active', now + 60000)
  const records = [{ number: 7, title: 'Fix the example', author: 'sam', mergedAt: published, mergeSha: headSha,
    url: 'https://github.com/' + repository + '/pull/7' }]
  db.prepare('INSERT INTO graduation_merge_history(repository, tag, revision, records) VALUES (?,?,?,?)')
    .run(repository, first.tag, JSON.stringify([null, headSha, published]), JSON.stringify(records))
  const path = '/api/graduation/releases'
  assert.deepEqual(await (await worker.fetch(request(path), env)).json(), catalog)
  assert.deepEqual(await (await worker.fetch(request(path + '/' + first.tag), env)).json(), { status: 'ready', ...result })
  const merges = path + '/' + first.tag + '/merges'
  assert.deepEqual(await (await worker.fetch(request(merges), env)).json(), { status: 'ready', records })
  assert.equal(await (await worker.fetch(request(merges, 'HEAD'), env)).text(), '')
  assert.equal((await worker.fetch(request(merges, 'POST'), env)).status, 405)
  const pending = await worker.fetch(request(path + '/' + later.tag), env)
  assert.equal(pending.status, 202)
  assert.ok(Number(pending.headers.get('Retry-After')) > 0)
  for (const suffix of ['/9.9.9', '/0.3.31%2Fother', '/%zz', '/0.2.1/merges/extra', '/0.2.1/unknown']) {
    assert.equal((await worker.fetch(request(path + suffix), env)).status, 404)
  }
  assert.equal((await worker.fetch(request(path, 'POST'), env)).status, 405)
})

test('prepared Class Photos need neither a GitHub request nor a D1 row', async t => {
  const publishedAt = '2025-06-01T00:00:00Z'
  const entry = { tag: '1.2.0', base: '1.1.0', publishedAt, updatedAt: publishedAt }
  const older = { ...entry, tag: '1.1.0', base: null }
  const directory = { repository, releases: [entry, older] }
  const baseSha = 'a'.repeat(40)
  const headSha = 'b'.repeat(40)
  const snapshot = {
    repository, tag: entry.tag, base: entry.base, baseSha, headSha,
    compareUrl: 'https://github.com/' + repository + '/compare/1.1.0...1.2.0',
    totalCommits: 1, countedCommits: 1, unattributedCommits: 0, botCommits: 0,
    contributors: [{ login: 'sam', count: 1, url: 'https://github.com/' + repository + '/commit/' + headSha }]
  }
  const path = 'data/release-photo-1.2.0-' + baseSha + '-' + headSha + '.json'
  const photoEntry = { ...entry, prs: [], snapshot: path }
  const files = new Map([
    ['/data/release-directory.json', directory],
    ['/data/release-photos.json', { repository, releases: [photoEntry] }],
    ['/' + path, snapshot]
  ])
  const env = { ASSETS: { fetch: ({ url }) => {
    const data = files.get(new URL(url).pathname)
    return data ? Response.json(data) : new Response(null, { status: 404 })
  } } }
  const ctx = { waitUntil: () => assert.fail('prepared assets are independent of background refresh') }
  t.mock.method(globalThis, 'fetch', () => assert.fail('prepared assets should never contact GitHub'))
  const api = '/api/graduation/releases'
  assert.deepEqual(await (await worker.fetch(request(api), env, ctx)).json(), directory)
  assert.deepEqual(await (await worker.fetch(request(api + '/1.2.0'), env, ctx)).json(), {
    status: 'ready', entry: photoEntry, snapshot
  })
  const historical = await worker.fetch(request(api + '/1.1.0'), env, ctx)
  assert.equal(historical.status, 202)
  assert.deepEqual(await historical.json(), { status: 'pending' })
  files.delete('/data/release-directory.json')
  const cold = await worker.fetch(request(api), env, ctx)
  assert.equal(cold.status, 202)
  assert.deepEqual(await cold.json(), { status: 'pending', repository, releases: [], complete: false })
})
