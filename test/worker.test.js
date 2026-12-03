import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { initial } from '../src/figurine.js'
import { launchAttribution, launchCampaign } from '../src/launch.js'
import { makeShareUrl } from '../src/share.js'
import worker from '../src/worker.js'

const request = (path, method = 'GET') => new Request('https://plaza.example' + path, { method })

test('the public roster returns D1 claims and rejects writes', async () => {
  let reads = 0
  const env = {
    DB: { prepare: () => ({ all: async () => {
      reads++
      return { results: [{ login: 'contributor', figure: '{"hair":2}' }] }
    } }) }
  }
  const roster = await worker.fetch(request('/api/claims'), env)
  assert.deepEqual(await roster.json(), [{ login: 'contributor', figure: { hair: 2 } }])
  assert.equal(roster.headers.get('X-Content-Type-Options'), 'nosniff')
  assert.equal(roster.headers.get('Cache-Control'), 'public, max-age=60')
  const write = await worker.fetch(request('/api/claims', 'POST'), env)
  assert.equal(write.status, 405)
  assert.equal(write.headers.get('Allow'), 'GET, HEAD')
  assert.equal(reads, 1)
  const head = await worker.fetch(request('/api/claims', 'HEAD'), env)
  assert.equal(head.status, 200)
  assert.equal(await head.text(), '')
})

test('production publication accepts a matching contributor and approved plaza link', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dify-plaza-claim-'))
  const snapshot = join(directory, 'contributions.json')
  const database = new DatabaseSync(':memory:')
  const script = fileURLToPath(new URL('../scripts/prepare-claim.mjs', import.meta.url))
  const prepare = (login, link) => execFileSync(process.execPath, [script, login, link, snapshot], {
    encoding: 'utf8', env: { ...process.env, SOURCE_REPOSITORY: 'langgenius/dify' }, stdio: ['ignore', 'pipe', 'pipe']
  })
  const site = 'https://contributor.langgenius.app/'
  const login = 'Contributor-1'
  const link = makeShareUrl(site, initial, login, 'en').href
  try {
    await writeFile(snapshot, JSON.stringify({
      repository: 'langgenius/dify', complete: true, contributors: { [login.toLowerCase()]: { login } }
    }))
    database.exec(await readFile(new URL('../migrations/0001_public_claims.sql', import.meta.url), 'utf8'))
    assert.throws(() => prepare(login, link.replace('contributor.langgenius.app', 'example.com')))
    assert.throws(() => prepare('outsider', makeShareUrl(site, initial, 'outsider', 'en').href))
    assert.throws(() => prepare('outsider', link))
    database.exec(prepare(login.toLowerCase(), link))
    database.exec(prepare(login, link))
    const row = database.prepare('SELECT login, figure FROM public_claims').get()
    assert.equal(row.login, login)
    assert.equal(JSON.parse(row.figure).hair, initial.hair)
    assert.equal(database.prepare('SELECT count(*) AS count FROM public_claims').get().count, 1)
  } finally {
    database.close()
    await rm(directory, { recursive: true, force: true })
  }
})

test('static assets and missing API paths are handled separately', async () => {
  const env = { ASSETS: { fetch: request => new Response(new URL(request.url).pathname) } }
  assert.equal(await (await worker.fetch(request('/brand/mark.svg'), env)).text(), '/brand/mark.svg')
  assert.equal((await worker.fetch(request('/api/unknown'), env)).status, 404)
})

test('public navigation failures keep their HTTP status and localized recovery links', async t => {
  t.mock.method(console, 'error', () => {})
  const env = { ASSETS: { fetch: request => {
    if (new URL(request.url).pathname === '/busy') throw new Error('Storage unavailable')
    return new Response('asset missing', { status: 404 })
  } } }
  const headers = { Accept: 'text/html', 'Accept-Language': 'fr-FR,ja;q=0.9,en;q=0.7' }
  const get = (path, method = 'GET') => worker.fetch(new Request('https://plaza.example' + path, { method, headers }), env)
  const missing = await get('/an-old-link')
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('Content-Language'), 'ja')
  assert.equal(missing.headers.get('X-Robots-Tag'), 'noindex')
  assert.match(await missing.text(), /href="\/\?lang=ja#plaza"/)
  const unavailable = await get('/busy?lang=zh-CN')
  assert.equal(unavailable.status, 503)
  assert.equal(unavailable.headers.get('Content-Language'), 'zh-CN')
  assert.match(await unavailable.text(), /页面暂时打不开/)
  const head = await get('/an-old-link', 'HEAD')
  assert.equal(head.status, 404)
  assert.equal(await head.text(), '')
  assert.equal(await (await get('/brand/unavailable.jpg')).text(), 'asset missing')
  assert.equal(await (await get('/api/unknown')).text(), '')
})

test('HTML gets browser security headers without losing the asset response metadata', async () => {
  const env = { ASSETS: { fetch: request => new URL(request.url).pathname === '/index.html'
    ? Response.redirect('https://plaza.example/')
    : new Response(null, { headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"plaza"' } })
  } }
  const home = await worker.fetch(request('/', 'HEAD'), env)
  const policy = home.headers.get('Content-Security-Policy')
  assert.match(policy, /(?:^|; )script-src 'self'(?:;|$)/)
  assert.match(policy, /worker-src 'self'/)
  assert.match(policy, /style-src-attr 'unsafe-inline'/)
  assert.match(policy, /frame-ancestors 'none'/)
  assert.equal(home.headers.get('X-Content-Type-Options'), 'nosniff')
  assert.equal(home.headers.get('X-Frame-Options'), 'DENY')
  assert.equal(home.headers.get('Referrer-Policy'), 'strict-origin-when-cross-origin')
  assert.equal(home.headers.get('ETag'), '"plaza"')
  const redirect = await worker.fetch(request('/index.html'), env)
  assert.equal(redirect.status, 302)
  assert.equal(redirect.headers.get('Location'), 'https://plaza.example/')
})

test('launch attribution keeps only recognized channels and the declared campaign', () => {
  const tagged = new URL(`https://plaza.example/?utm_source=x&utm_campaign=${launchCampaign}&utm_content=launch_post`)
  assert.deepEqual(launchAttribution(tagged, false), { source: 'x', campaign: launchCampaign })
  assert.deepEqual(launchAttribution(tagged, true), { source: 'figure', campaign: launchCampaign })
  assert.deepEqual(launchAttribution(new URL('https://plaza.example/?utm_source=unexpected&utm_campaign=unexpected'), false), { source: 'direct', campaign: '' })
})

test('launch telemetry deduplicates visits and accepts anonymous same-origin milestones', async () => {
  const database = new DatabaseSync(':memory:')
  try {
    const migration = new URL('../migrations/0002_launch_visits.sql', import.meta.url)
    database.exec(await readFile(migration, 'utf8'))
    let allowed = false
    const limited = []
    const env = {
      DB: { prepare: sql => ({ bind: (...values) => ({ run: () => database.prepare(sql).run(...values) }) }) },
      LAUNCH_EVENT_LIMIT: { limit: ({ key }) => {
        limited.push(key)
        return { success: allowed }
      } }
    }
    const payload = { visit: '14b60167-3daf-4886-a4a1-c34c02717c12', language: 'ja', source: 'figure', campaign: '', progress: 1 }
    const post = (body, headers = {}) => worker.fetch(new Request('https://plaza.example/api/launch-events', {
      method: 'POST', headers: { Origin: 'https://plaza.example', 'Content-Type': 'application/json; charset=UTF-8', ...headers }, body: JSON.stringify(body)
    }), env)
    assert.equal((await worker.fetch(request('/api/launch-events'), env)).status, 405)
    assert.equal((await post(payload, { Origin: 'https://other.example' })).status, 403)
    assert.equal((await post(payload, { 'Sec-GPC': '1' })).status, 204)
    assert.equal((await post(payload, { 'Content-Type': 'text/plain' })).status, 415)
    assert.equal((await post({ ...payload, visit: 'not-a-visit' })).status, 400)
    assert.equal((await post({ ...payload, campaign: 'unrecognized' })).status, 400)
    assert.equal((await post({ ...payload, login: 'untracked' })).status, 400)
    assert.equal((await post({ ...payload, visit: 'a'.repeat(1000) })).status, 400)
    assert.deepEqual(limited, [])
    const throttled = await post(payload, { 'CF-Connecting-IP': '192.0.2.8' })
    assert.equal(throttled.status, 429)
    assert.equal(throttled.headers.get('Retry-After'), '60')
    assert.deepEqual(limited, ['192.0.2.8'])
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM launch_visits').get().count, 0)

    allowed = true
    for (const progress of [1, 15, 3, 15, 17]) {
      assert.equal((await post({ ...payload, progress })).status, 204)
    }
    const rows = database.prepare('SELECT visit, source, campaign, language, progress FROM launch_visits').all()
    assert.deepEqual(rows.map(row => ({ ...row })), [{ ...payload, progress: 31 }])
    const report = await readFile(new URL('../docs/design/launch-report.sql', import.meta.url), 'utf8')
    const result = database.prepare(report).get()
    assert.equal(result.completion_pct, 100)
    assert.equal(result.figure_lookup_pct, 100)
  } finally {
    database.close()
  }
})
