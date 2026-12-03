import assert from 'node:assert/strict'
import test from 'node:test'
import { graduationApi } from '../src/graduation-api.js'

const repository = 'langgenius/dify'
const entry = { tag: '1.20.0', base: '1.19.0', publishedAt: '2026-11-18', updatedAt: '2026-11-18' }
const endpoint = 'https://plaza.example/api/graduation/releases'

function cacheFixture(t) {
  const saved = new Map()
  const jobs = []
  const before = Object.getOwnPropertyDescriptor(globalThis, 'caches')
  Object.defineProperty(globalThis, 'caches', { configurable: true, value: { default: {
    async match(key) { return saved.get(key.url)?.clone() },
    async put(key, response) { saved.set(key.url, response) }
  } } })
  t.after(() => before ? Object.defineProperty(globalThis, 'caches', before) : delete globalThis.caches)
  return { saved, jobs, ctx: { waitUntil(job) { jobs.push(job) } } }
}

test('a complete catalog is cached by route and repository and supports HEAD and conditional requests', async t => {
  const { saved, ctx, jobs } = cacheFixture(t)
  let reads = 0
  const env = { ASSETS: { fetch: async () => {
    reads++
    return Response.json({ repository, releases: [entry] })
  } } }
  const first = await graduationApi(new Request(endpoint + '?source=home'), env, ctx)
  assert.equal(first.headers.get('Server-Timing'), 'release-cache;desc="MISS"')
  assert.equal(first.headers.get('Cache-Control'), 'public, max-age=0, must-revalidate')
  assert.deepEqual(await first.json(), { repository, releases: [entry] })
  await Promise.all(jobs)
  assert.equal(saved.size, 1)
  const head = await graduationApi(new Request(endpoint + '?source=studio', { method: 'HEAD' }), env, ctx)
  assert.equal(head.headers.get('Server-Timing'), 'release-cache;desc="HIT"')
  assert.equal(await head.text(), '')
  const conditional = await graduationApi(new Request(endpoint, { headers: {
    'If-None-Match': '"something-else", W/' + first.headers.get('ETag')
  } }), env, ctx)
  assert.equal(conditional.status, 304)
  assert.equal(await conditional.text(), '')
  assert.equal(reads, 1)

  const wrongRepository = await graduationApi(new Request(endpoint), { ...env, SOURCE_REPOSITORY: 'example/other' }, ctx)
  assert.equal(wrongRepository.status, 202)
  assert.equal(wrongRepository.headers.get('Cache-Control'), 'no-store')
  assert.equal(saved.size, 1)
  assert.equal(reads, 2)
})

test('a failing cache falls back to the release sources and never caches pending results', async t => {
  const { saved, ctx } = cacheFixture(t)
  globalThis.caches.default.match = async () => { throw new Error('not available') }
  const env = { ASSETS: { fetch: async () => new Response(null, { status: 404 }) } }
  const response = await graduationApi(new Request(endpoint), env, ctx)
  assert.equal(response.status, 202)
  assert.ok(Number(response.headers.get('Retry-After')) > 0)
  assert.equal(saved.size, 0)
})
