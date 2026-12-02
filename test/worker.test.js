import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { launchAttribution, launchCampaign } from '../src/launch.js'
import { contributorFigure } from '../src/plaza.js'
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
  const write = await worker.fetch(request('/api/claims', 'POST'), env)
  assert.equal(write.status, 405)
  assert.equal(write.headers.get('Allow'), 'GET, HEAD')
  assert.equal(reads, 1)
  const head = await worker.fetch(request('/api/claims', 'HEAD'), env)
  assert.equal(head.status, 200)
  assert.equal(await head.text(), '')
})

test('plaza refresh keeps real contributor references and approved figures in separate tables', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'dify-plaza-test-'))
  const snapshot = join(directory, 'index.json')
  const database = new DatabaseSync(':memory:')
  try {
    for (const filename of ['0001_public_claims.sql', '0003_indexed_plaza.sql']) {
      database.exec(await readFile(new URL(`../migrations/${filename}`, import.meta.url), 'utf8'))
    }
    const env = { DB: { prepare: sql => ({
      first: () => database.prepare(sql).get(), all: () => ({ results: database.prepare(sql).all() })
    }) } }
    const plaza = method => worker.fetch(request('/api/plaza', method), env)
    assert.equal((await plaza('GET')).status, 503)
    assert.equal((await plaza('POST')).status, 405)

    const contributors = Object.fromEntries(Array.from({ length: 251 }, (_, i) => {
      const login = `Contributor-${i}`
      return [login.toLowerCase(), { login, kind: 'pull', ref: String(i + 1), date: new Date(i * 60_000).toISOString() }]
    }))
    const index = { repository: 'langgenius/dify', complete: true, generatedAt: '2026-12-02T00:00:00.000Z', contributors }
    const prepare = (script, ...args) => execFileSync(process.execPath, [new URL(`../scripts/${script}`, import.meta.url).pathname, ...args], { encoding: 'utf8', env: { ...process.env, SOURCE_REPOSITORY: index.repository }, stdio: ['ignore', 'pipe', 'pipe'] })
    await writeFile(snapshot, JSON.stringify(index))
    database.exec(prepare('prepare-roster.mjs', snapshot))

    const login = 'Contributor-0'
    const figure = contributorFigure(login)
    const link = makeShareUrl('https://contributor.langgenius.app/', figure, login, 'en')
    assert.deepEqual(figure, contributorFigure(login.toLowerCase()))
    assert.throws(() => prepare('prepare-claim.mjs', login, link.href.replace('contributor.langgenius.app', 'example.com'), snapshot))
    const outsider = makeShareUrl('https://contributor.langgenius.app/', figure, 'outsider', 'en')
    assert.throws(() => prepare('prepare-claim.mjs', 'outsider', outsider.href, snapshot))
    database.exec(prepare('prepare-claim.mjs', login.toLowerCase(), link.href, snapshot))

    await writeFile(snapshot, JSON.stringify({ ...index, generatedAt: '2026-12-01T00:00:00.000Z', contributors: { [login.toLowerCase()]: contributors[login.toLowerCase()] } }))
    database.exec(prepare('prepare-roster.mjs', snapshot))
    const body = await (await plaza('GET')).json()
    assert.equal(body.snapshotAt, index.generatedAt)
    assert.equal(body.contributors.length, 126)
    assert.equal(new Set(body.contributors.map(entry => entry.login)).size, 126)
    assert.deepEqual(body.contributors[0], { login, kind: 'pull', ref: '1' })
    assert.equal(body.contributors.at(-1).login, 'Contributor-250')
    assert.equal(body.claims.length, 1)
    assert.equal(body.claims[0].login, login)
    assert.equal(body.claims[0].figure.hair, figure.hair)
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
    const env = { DB: { prepare: sql => ({ bind: (...values) => ({ run: () => database.prepare(sql).run(...values) }) }) } }
    const payload = { visit: '14b60167-3daf-4886-a4a1-c34c02717c12', language: 'ja', source: 'figure', campaign: '', progress: 1 }
    const post = (body, headers = {}) => worker.fetch(new Request('https://plaza.example/api/launch-events', {
      method: 'POST', headers: { Origin: 'https://plaza.example', ...headers }, body: JSON.stringify(body)
    }), env)
    assert.equal((await worker.fetch(request('/api/launch-events'), env)).status, 405)
    assert.equal((await post(payload, { Origin: 'https://other.example' })).status, 403)
    assert.equal((await post(payload, { 'Sec-GPC': '1' })).status, 204)
    assert.equal((await post({ ...payload, visit: 'not-a-visit' })).status, 400)
    assert.equal((await post({ ...payload, campaign: 'unrecognized' })).status, 400)
    assert.equal((await post({ ...payload, login: 'untracked' })).status, 400)
    assert.equal((await post({ ...payload, visit: 'a'.repeat(1000) })).status, 400)
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM launch_visits').get().count, 0)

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
