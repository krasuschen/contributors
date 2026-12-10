import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { getGraduationMerges } from '../src/graduation-merges.js'

const repository = 'langgenius/dify'
const sha = n => n.toString(16).padStart(40, '0')
const commit = (n, message) => ({ sha: sha(n), commit: { message } })
const pull = (number, n, extra) => ({
  number, title: 'Fix ' + number, base: { repo: { full_name: repository } }, user: { login: 'author', id: 42 },
  merge_commit_sha: sha(n), merged_at: '2025-01-01T00:00:00Z', ...extra
})

function fixture(t, commits, notes = [], base = '0.9.0') {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  for (const name of ['0006_graduation_history', '0007_graduation_merges', '0008_graduation_github_cooldown']) {
    sql.exec(readFileSync(new URL('../migrations/' + name + '.sql', import.meta.url), 'utf8'))
  }
  const DB = { prepare: query => ({ bind: (...args) => ({
    first: () => sql.prepare(query).get(...args) || null,
    run: () => sql.prepare(query).run(...args)
  }) }) }
  const entry = { tag: '1.0.0', base, updatedAt: '2025-02-01', publishedAt: '2025-01-01',
    prs: notes.map(number => ({ number })) }
  const snapshot = { tag: entry.tag, repository, baseSha: base ? sha(99) : null, headSha: sha(1000), totalCommits: commits.length }
  const cachePhoto = () => sql.prepare('INSERT OR REPLACE INTO graduation_history_photos(repository,tag,result,checked_at) VALUES (?,?,?,?)')
    .run(repository, entry.tag, JSON.stringify({ entry, snapshot }), Date.now())
  cachePhoto()
  const calls = [], pulls = new Map(), associations = new Map()
  let failure
  async function fetch(input) {
    const url = new URL(input)
    assert.equal(url.origin, 'https://api.github.com')
    const path = url.pathname.slice(('/repos/' + repository + '/').length)
    calls.push(path)
    if (path === failure) return new Response('', { status: 403, headers: { 'Retry-After': '80' } })
    if (path.startsWith('compare/') || path === 'commits') {
      if (path === 'commits') assert.equal(url.searchParams.get('sha'), snapshot.headSha)
      else assert.equal(path, 'compare/' + snapshot.baseSha + '...' + snapshot.headSha)
      const first = (Number(url.searchParams.get('page')) - 1) * 100
      const items = commits.slice(first, first + 100)
      return Response.json(path === 'commits' ? items : { commits: items, total_commits: commits.length })
    }
    if (path === 'pulls') {
      assert.equal(url.searchParams.get('state'), 'all')
      const page = Number(url.searchParams.get('page'))
      return Response.json([...pulls.values()].sort((a, b) => a.number - b.number).slice(100 * (page - 1), page * 100))
    }
    if (path.startsWith('pulls/')) {
      const found = pulls.get(Number(path.slice(6)))
      return found ? Response.json(found) : new Response(null, { status: 404 })
    }
    const match = /^commits\/([0-9a-f]{40})\/pulls$/.exec(path)
    assert.ok(match)
    const first = 100 * (Number(url.searchParams.get('page')) - 1)
    return Response.json((associations.get(match[1]) || []).slice(first, first + 100))
  }
  return { sql, calls, pulls, associations, snapshot, cachePhoto, setFailure: value => { failure = value },
    load: () => getGraduationMerges({ DB }, entry, { fetch }) }
}

async function finish(f) {
  let result
  for (let i = 0; i < 40; i++) {
    result = await f.load()
    if (result.status === 'ready') return result
  }
  assert.fail('did not complete')
}

test('release room verifies merged SHAs, finds unlisted and custom-message pulls, and caches the frozen result', async t => {
  const commits = Array.from({ length: 12 }, (_, i) => commit(i + 1, 'Change (#' + (12 + i) + ')'))
  commits.push(commit(80, 'Custom subject'), commit(81, 'Direct commit'), commit(82, 'Merge pull request #31 from org/check'))
  const f = fixture(t, commits, [33, 34, 35])
  for (let n = 0; n < 12; n++) f.pulls.set(12 + n, pull(12 + n, n + 1))
  f.pulls.set(31, pull(31, 82, { merged_at: '2025-01-02T00:00:00Z' }))
  f.pulls.set(33, pull(33, 9000)) // merged elsewhere, but mentioned by the release
  f.pulls.set(34, pull(34, 1, { merged_at: null }))
  f.pulls.set(35, pull(35, 2, { base: { repo: { full_name: 'other/repo' } } }))
  const body_html = '<a data-hovercard-type="issue" href="https://github.com/langgenius/dify/issues/86">#86</a>'
  f.associations.set(sha(80), [pull(90, 80, { user: null, body_html }), pull(91, 8500)])
  const result = await finish(f)
  assert.equal(result.records.length, 14)
  assert.equal(result.records[0].number, 31)
  assert.equal(result.records[0].authorId, '42')
  assert.ok(f.calls.includes('pulls'))
  assert.ok(f.calls.includes('commits/' + sha(80) + '/pulls'))
  assert.equal(result.records.find(row => row.number === 90).author, null)
  assert.deepEqual(result.records.find(row => row.number === 90).referencedIssues, [{ repository, number: 86 }])
  assert.equal(result.records[0].url, 'https://github.com/langgenius/dify/pull/31')
  assert.deepEqual(result.records.map(r => r.number).filter(n => [33, 34, 35, 91].includes(n)), [])
  f.calls.length = 0
  assert.deepEqual(await f.load(), result)
  assert.deepEqual(f.calls, [])

  f.snapshot.headSha = sha(81)
  f.cachePhoto()
  assert.equal((await f.load()).status, 'pending')
  assert.ok(f.calls.some(path => path.endsWith('...' + sha(81))))
})

test('partial verified rows survive rate limits and are sorted after resumption', async t => {
  const f = fixture(t, [commit(1, 'A (#1)'), commit(2, 'B (#2)')])
  f.pulls.set(1, pull(1, 1))
  f.pulls.set(2, pull(2, 2))
  f.setFailure('pulls/2')
  const partial = await f.load()
  assert.equal(partial.status, 'pending')
  assert.deepEqual(partial.records.map(r => r.number), [1])
  assert.equal(partial.retryAfter, 80)
  const n = f.calls.length
  assert.deepEqual((await f.load()).records, partial.records)
  assert.equal(f.calls.length, n)
  f.sql.exec('UPDATE graduation_merge_history SET locked_until=0; DELETE FROM graduation_github_cooldown')
  f.setFailure(null)
  assert.deepEqual((await finish(f)).records.map(r => r.number), [2, 1])
})

test('initial release paginates associated PRs and a release with no merges stays empty', async t => {
  const f = fixture(t, [commit(1, 'Initial source')], [], null)
  f.associations.set(sha(1), Array.from({ length: 100 }, (_, i) => pull(i + 1, 1000 + i)).concat(pull(300, 1)))
  assert.equal((await f.load()).status, 'pending')
  const result = await finish(f)
  assert.deepEqual(result.records.map(r => r.number), [300])
  assert.ok(f.calls.includes('commits'))
  const other = fixture(t, [commit(3, 'Another direct commit')])
  assert.deepEqual(await finish(other), { status: 'ready', records: [] })
})

test('range discovery resumes and a concurrent reader does not redo active lookups', async t => {
  const commits = Array.from({ length: 301 }, (_, i) => commit(i + 1, 'Source'))
  const f = fixture(t, commits, [123])
  f.pulls.set(123, pull(123, 301))
  assert.deepEqual((await f.load()).records, [])
  assert.equal(f.calls.length, 3)
  f.sql.exec("UPDATE graduation_merge_history SET owner='other',locked_until=9999999999999")
  assert.equal((await f.load()).status, 'pending')
  assert.equal(f.calls.length, 3)
  f.sql.exec('UPDATE graduation_merge_history SET locked_until=0')
  const resumed = await f.load()
  assert.deepEqual(resumed.records.map(r => r.number), [123])
  assert.equal(f.calls.filter(path => path.startsWith('compare/')).length, 4)
})
