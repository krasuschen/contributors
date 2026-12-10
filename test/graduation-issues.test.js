import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { getGraduationIssues } from '../src/graduation-issues.js'
import { referencedIssues } from '../src/graduation-issue-references.js'

const repository = 'langgenius/dify'
const release = { tag: '1.0.0', updatedAt: '2025-02-28' }
const snapshot = { repository, tag: release.tag, baseSha: 'a'.repeat(40), headSha: 'b'.repeat(40) }
const photo = { entry: release, snapshot, status: 'ready' }
const ref = number => ({ repository, number })
const link = (n, repo = repository, kind = 'issue') =>
  `<a class="issue-link" data-hovercard-type="${kind}" href="https://github.com/${repo}/issues/${n}">#${n}</a>`
const pr = number => ({ number, mergedAt: new Date(Date.UTC(2025, 1, number)).toISOString() })
const full = (number, html) => ({ number, base: { repo: { full_name: repository } }, body_html: html })

function cache(t, records, request, token) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const migration of ['0007_graduation_merges', '0008_graduation_github_cooldown', '0011_graduation_issues']) {
    db.exec(readFileSync(new URL('../migrations/' + migration + '.sql', import.meta.url), 'utf8'))
  }
  const revision = JSON.stringify([snapshot.baseSha, snapshot.headSha, release.updatedAt])
  db.prepare('INSERT INTO graduation_merge_history(repository,tag,revision,records) VALUES(?,?,?,?)')
    .run(repository, release.tag, revision, JSON.stringify(records))
  const env = { GITHUB_TOKEN: token, DB: { prepare: sql => ({ bind: (...args) => ({
    first: () => db.prepare(sql).get(...args) || null, run: () => db.prepare(sql).run(...args)
  }) }) } }
  function load(page = 1, cacheOnly = false) {
    return getGraduationIssues(env, release, page, { photo, cacheOnly, fetch: request })
  }
  return { env, db, load }
}

test('only typed issue links in the rendered public PR body enter anonymous pages', () => {
  const hidden = '<!-- ' + link('22') + ' -->'
  const example = '&lt;a href="https://github.com/langgenius/dify/issues/11"&gt;'
  const plain = '<a href="https://github.com/langgenius/dify/issues/12">an arbitrary link</a>'
  const disguised = '<a title=\' data-hovercard-type="issue"\' href="https://github.com/langgenius/dify/issues/100">manual</a>'
  const html = [hidden, example, plain, disguised, link(22, 'elsewhere/private'), link(18, repository, 'pull_request'),
    link(1).replace('/issues/', '/pull/'), link(14, 'LANGGENIUS/DIFY'), link(14), link(15)].join('\n')
  assert.deepEqual(referencedIssues(full(10, html), repository), [ref(14), ref(15)])
  assert.equal(referencedIssues({ body: 'Fixes #18' }, repository), undefined)
  assert.deepEqual(referencedIssues({ body: null }, repository), [])
})

test('anonymous historical pages backfill legacy records, reuse embedded links, and refresh edited bodies', async t => {
  let target = 41
  const seen = []
  const records = Array.from({ length: 11 }, (_, i) => ({ ...pr(i + 1), referencedIssues: [] }))
  records[0] = pr(1)
  records[10].referencedIssues = [ref(55)]
  const { db, load } = cache(t, records.reverse(), (url, { headers }) => {
    const number = Number(new URL(url).pathname.split('/').at(-1))
    if (url.includes('/issues/')) return Response.json({ number, labels: [{ name: '🐞 bug' }], state: 'open' })
    assert.equal(headers.Accept, 'application/vnd.github.full+json')
    seen.push(number)
    return Response.json(full(number, link(target)))
  })
  assert.equal((await load(1, true)).status, 'pending')
  assert.equal((await load(3)).status, 'missing')
  assert.deepEqual(seen, [])
  const first = await load()
  assert.equal(first.nextPage, 2)
  assert.deepEqual(first.records.map(row => row.number), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  assert.deepEqual(first.records[0].issues, [{ ...ref(41), labels: ['🐞 bug'] }])
  assert.deepEqual(await load(), first)
  const second = await load(2)
  assert.deepEqual(second.records, [{ number: 11, issues: [{ ...ref(55), labels: ['🐞 bug'] }] }])
  assert.equal(second.nextPage, null)
  assert.deepEqual(seen, [1])
  db.prepare('UPDATE graduation_issue_pages SET fresh_until=? WHERE page=2').run(Date.now() - 500)
  const stale = await load(2, true)
  assert.ok(stale.needsRefresh && stale.stale)
  target = 60
  assert.deepEqual((await load(2)).records[0].issues, [{ ...ref(60), labels: ['🐞 bug'] }])
  assert.deepEqual(seen, [1, 11])
})

test('authenticated lookup merges body and closing links, filters private issues, and resumes long connections', async t => {
  const requests = []
  const node = (number, nameWithOwner, visibility) => ({ number, title: 'Issue ' + number, labels: { nodes: [{ name: 'bug' }] }, state: 'CLOSED', stateReason: 'COMPLETED', repository: { nameWithOwner, visibility } })
  const { env, db, load } = cache(t, [{ ...pr(1), referencedIssues: [] }, { ...pr(2), referencedIssues: [] }], (url, options) => {
    if (url.endsWith('/issues/12')) return Response.json({ number: 12, state: 'open', labels: [] })
    assert.equal(url, 'https://api.github.com/graphql')
    assert.equal(options.headers.Authorization, 'Bearer test-token')
    const { query, variables } = JSON.parse(options.body)
    assert.match(query, /closingIssuesReferences\(first:100/)
    requests.push(variables)
    const nodes = variables.after0 ? [node(10, 'other/repo', 'PUBLIC')] :
      [node(7, repository, 'PUBLIC'), node(8, 'secret/name', 'PRIVATE'), node(9, 'org/internal', 'INTERNAL')]
    const pr0 = { number: 1, bodyHTML: link(7), closingIssuesReferences: {
      nodes, pageInfo: { hasNextPage: !variables.after0, endCursor: variables.after0 ? 'second' : 'first' }
    } }
    const errors = variables.after0 ? [] : [{ type: 'NOT_FOUND', path: ['repository', 'pr1'] }]
    return Response.json({ data: { repository: { visibility: 'PUBLIC', pr0, pr1: null } }, errors })
  }, 'test-token')
  assert.equal((await load()).status, 'pending')
  const ready = await load()
  assert.deepEqual(ready.records, [{ number: 1, issues: [
    { ...ref(7), title: 'Issue 7', completed: true, labels: ['bug'] }, { repository: 'other/repo', number: 10, title: 'Issue 10', completed: true, labels: ['bug'] }
  ] }, { number: 2, issues: [] }])
  assert.equal(requests.length, 2)
  assert.equal(requests[1].after0, 'first')
  env.GITHUB_TOKEN = undefined
  assert.equal((await load(1, true)).status, 'pending')
  assert.deepEqual((await load()).records.map(row => row.issues), [[], []])
  // Key membership and ordering must invalidate a completed page, even if the tag is unchanged.
  db.prepare('UPDATE graduation_merge_history SET records=?').run(JSON.stringify([{ ...pr(3), referencedIssues: [ref(12)] }]))
  assert.deepEqual((await load()).records, [{ number: 3, issues: [{ ...ref(12), labels: [] }] }])
})

test('issue page lease coalesces concurrent requests and GraphQL rate failures share worker cooldown', async t => {
  let releaseRequest, called = 0
  const { db, load } = cache(t, [pr(1)], () => { called++; return new Promise(resolve => { releaseRequest = resolve }) }, 'token')
  const pending = load()
  await new Promise(resolve => setImmediate(resolve))
  const locked = await load()
  assert.ok(locked.active)
  releaseRequest(Response.json({ errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] }, { headers: { 'Retry-After': '90' } }))
  const limited = await pending
  assert.equal(limited.status, 'pending')
  assert.ok(limited.retryAfter >= 89)
  assert.ok(db.prepare('SELECT retry_until FROM graduation_github_cooldown').get().retry_until > Date.now())
  assert.equal((await load()).status, 'pending')
  assert.equal(called, 1)
})

test('unreadable source repositories never publish private data, and missing or failed responses stay distinct', async t => {
  const privatePR = { number: 1, bodyHTML: link(200), closingIssuesReferences: {
    nodes: [], pageInfo: { hasNextPage: false, endCursor: null }
  } }
  for (const reply of [
    { data: { repository: { visibility: 'PRIVATE', pr0: privatePR } } },
    { data: { repository: null }, errors: [{ type: 'NOT_FOUND', path: ['repository'] }] }
  ]) {
    const { load } = cache(t, [pr(1)], () => Response.json(reply), 'token')
    assert.deepEqual((await load()).records, [{ number: 1, issues: [] }])
  }
  const { load } = cache(t, [pr(1)], () => Response.json({
    data: { repository: { visibility: 'PUBLIC', pr0: privatePR } },
    errors: [{ type: 'NOT_FOUND', path: ['repository', 'pr0', 'closingIssuesReferences'] }]
  }), 'token')
  assert.equal((await load()).status, 'pending')
})

test('a rejected publication credential can still read public rendered PR references', async t => {
  const requests = []
  const { load } = cache(t, [pr(1)], (url, options) => {
    requests.push(url)
    if (url.endsWith('/graphql')) return new Response(null, { status: 401 })
    assert.equal(options.headers.Authorization, undefined)
    if (url.endsWith('/issues/90')) return Response.json({ number: 90, labels: [{ name: 'perf' }], state: 'closed', state_reason: 'not_planned' })
    return Response.json(full(1, link(90)))
  }, 'expired')
  assert.deepEqual((await load()).records[0].issues, [{ ...ref(90), labels: ['perf'] }])
  assert.deepEqual(requests, ['https://api.github.com/graphql', 'https://api.github.com/repos/langgenius/dify/pulls/1',
    'https://api.github.com/repos/langgenius/dify/issues/90'])
})

test('many body references resume in bounded batches and reuse metadata for a shared issue', async t => {
  const links = Array.from({ length: 10 }, (_, i) => ref(100 + i))
  const reads = []
  const { load } = cache(t, [
    { ...pr(1), referencedIssues: links }, { ...pr(2), referencedIssues: [links[0]] }
  ], url => {
    const number = Number(url.split('/').at(-1))
    reads.push(number)
    return Response.json({ number, state: 'open', labels: [{ name: 'feat:webapp' }] })
  })
  assert.equal((await load()).status, 'pending')
  assert.equal(reads.length, 8)
  const { records } = await load()
  assert.deepEqual(reads, links.map(link => link.number))
  assert.deepEqual(records[0].issues[0], records[1].issues[0])
  assert.deepEqual(records[0].issues[9].labels, ['feat:webapp'])
})

test('an optional label lookup failure leaves the issue association available', async t => {
  const { load } = cache(t, [{ ...pr(1), referencedIssues: [ref(24)] }], () => new Response(null, { status: 502 }))
  assert.deepEqual((await load()).records, [{ number: 1, issues: [ref(24)] }])
})

test('an anonymous label rate limit cannot suspend authenticated release requests', async t => {
  const { load, db } = cache(t, [pr(1)], url => {
    if (url.endsWith('/graphql')) return Response.json({ data: { repository: { visibility: 'PUBLIC',
      pr0: { number: 1, bodyHTML: link(88), closingIssuesReferences: { nodes: [], pageInfo: { hasNextPage: false } } }
    } } })
    return new Response(null, { status: 429, headers: { 'Retry-After': '60' } })
  }, 'token')
  assert.deepEqual((await load()).records, [{ number: 1, issues: [ref(88)] }])
  assert.equal(db.prepare('SELECT retry_until FROM graduation_github_cooldown WHERE repository=?').get(repository), undefined)
})
