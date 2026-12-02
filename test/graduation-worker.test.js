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
