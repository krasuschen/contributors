import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../scripts/release-photo.mjs', import.meta.url))

// Executed in the CLI child process via --import. Every fetch is recorded, even failures.
function installGitHubFixture(appendFileSync, readFileSync) {
  const repo = 'langgenius/dify'
  const tags = ['0.9.9', '1.0.0', '1.0.1', '1.0.2']
  const refs = Object.fromEntries(tags.map((tag, i) => [tag, String(i + 1).repeat(40)]))
  if (process.env.MOVE_TAG) refs['1.0.2'] = 'a'.repeat(40)
  const releases = tags.slice(1).map((tag, i) => ({
    tag_name: tag, published_at: '2025-03-0' + (i + 1) + 'T00:00:00Z', draft: false, prerelease: false,
    body: 'Full Changelog: https://github.com/' + repo + '/compare/' + tags[i] + '...' + tag,
    body_html: '<a href="https://github.com/' + repo + '/pull/' + (i + 1) + '">PR</a>'
  }))
  globalThis.fetch = async input => {
    const url = new URL(input)
    if (url.origin === 'https://contributor.langgenius.app') {
      appendFileSync('requests.txt', url.pathname + '\n')
      if (!process.env.RESTORE_DIR) return new Response(null, { status: 404 })
      return Response.json(JSON.parse(readFileSync(process.env.RESTORE_DIR + url.pathname, 'utf8')))
    }
    const base = '/repos/' + repo + '/'
    assertEndpoint(url.origin === 'https://api.github.com' && url.pathname.startsWith(base))
    const endpoint = url.pathname.slice(base.length)
    appendFileSync('requests.txt', endpoint + '\n')
    if (process.env.OFFLINE) throw new Error('Offline test made an HTTP request')
    if (process.env.FAIL_FETCH === endpoint) return new Response(null, { status: 503 })
    if (endpoint === 'releases') return Response.json([
      ...releases,
      { tag_name: '0.9.9', published_at: '2025-02-01T00:00:00Z', draft: false, prerelease: false }
    ])
    if (endpoint.startsWith('releases/tags/')) {
      const release = releases.find(item => item.tag_name === endpoint.slice('releases/tags/'.length))
      if (release) return Response.json(release)
    }
    if (endpoint.startsWith('commits/')) {
      const sha = refs[endpoint.slice('commits/'.length)]
      if (sha) return Response.json({ sha })
    }
    if (endpoint.startsWith('compare/')) {
      const [, sha] = endpoint.split('...')
      assertEndpoint(Object.values(refs).includes(sha))
      return Response.json({ total_commits: 1, commits: [{
        sha, author: { type: 'User', login: 'octocat' }, html_url: 'https://github.com/' + repo + '/commit/' + sha
      }] })
    }
    throw new Error('Unexpected GitHub endpoint ' + endpoint)
  }
  function assertEndpoint(condition) {
    if (!condition) throw new Error('Unexpected GitHub origin, repository or reference')
  }
}

function makeWorkspace(t) {
  const dir = mkdtempSync(join(tmpdir(), 'plaza-cli-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const preload = join(dir, 'github.mjs')
  writeFileSync(preload, "import { appendFileSync, readFileSync } from 'node:fs'\n(" + installGitHubFixture.toString() + ')(appendFileSync, readFileSync)\n')
  const publicDir = join(dir, 'public')
  const data = join(publicDir, 'data')
  const manifest = () => JSON.parse(readFileSync(join(data, 'release-photos.json'), 'utf8'))
  function run(args = [], env = {}, expected = 0) {
    writeFileSync(join(dir, 'requests.txt'), '')
    const child = spawnSync(process.execPath, ['--import', preload, script, ...args], {
      cwd: dir, encoding: 'utf8', env: { ...process.env, ...env }
    })
    assert.ifError(child.error)
    assert.equal(child.status, expected, child.stdout + child.stderr)
    return readFileSync(join(dir, 'requests.txt'), 'utf8').split('\n').filter(Boolean)
  }
  function fileFor(entry) {
    return join(publicDir, entry.snapshot || 'data/release-photo-' + entry.tag + '.json')
  }
  return { run, publicDir, data, manifest, fileFor }
}

test('deployment packages a full directory and restores verified photos from the previous deployment', t => {
  const original = makeWorkspace(t)
  original.run(['--deploy'])
  const directory = workspace => JSON.parse(readFileSync(join(workspace.data, 'release-directory.json'), 'utf8'))
  const fresh = directory(original)
  assert.deepEqual(fresh.releases.map(entry => entry.tag), ['1.0.2', '1.0.1', '1.0.0', '0.9.9'])
  assert.equal(fresh.releases.at(-1).base, null)
  assert.ok(original.manifest().releases.every(entry => entry.snapshot && readFileSync(original.fileFor(entry))))
  const next = makeWorkspace(t)
  const requests = next.run(['--deploy'], { FAIL_FETCH: 'releases', RESTORE_DIR: original.publicDir })
  assert.ok(requests.includes('/data/release-directory.json'))
  assert.deepEqual(directory(next), fresh)
  assert.deepEqual(next.manifest(), original.manifest())
  assert.deepEqual(next.run(['--check'], { OFFLINE: '1' }), [])
})

test('empty caches seed through the CLI and a complete cache satisfies ensure and check offline', t => {
  const { run, manifest } = makeWorkspace(t)
  assert.equal(run().filter(p => p.startsWith('compare/')).length, 3)
  assert.deepEqual(manifest().releases.map(r => r.tag), ['1.0.2', '1.0.1', '1.0.0'])
  assert.deepEqual(run([], { OFFLINE: '1' }), [])
  assert.deepEqual(run(['--check'], { OFFLINE: '1' }), [])
})

test('standalone validation rejects missing files and inconsistent totals, then ensure repairs them', t => {
  const { run, manifest, fileFor } = makeWorkspace(t)
  run()
  const [first, second] = manifest().releases
  const file = fileFor(first)
  const invalid = JSON.parse(readFileSync(file, 'utf8'))
  invalid.contributors[0].count++
  writeFileSync(file, JSON.stringify(invalid))
  assert.deepEqual(run(['--check'], { OFFLINE: '1' }, 1), [])
  rmSync(fileFor(second))
  const comparisons = run().filter(path => path.startsWith('compare/'))
  assert.equal(comparisons.length, 2)
  assert.deepEqual(run(['--check'], { OFFLINE: '1' }), [])
})

test('a failed moved-tag refresh leaves the old edition intact, then switches to a new range snapshot', t => {
  const { run, manifest, data, fileFor } = makeWorkspace(t)
  run()
  const originals = new Map(readdirSync(data).map(name => [name, readFileSync(join(data, name), 'utf8')]))
  for (const name of originals.keys()) utimesSync(join(data, name), 100, 100)
  const unchanged = run(['--refresh'])
  assert.ok(unchanged.includes('releases'))
  assert.equal(unchanged.filter(p => p.startsWith('compare/')).length, 0)
  for (const name of originals.keys()) assert.equal(statSync(join(data, name)).mtimeMs, 100000)

  const old = fileFor(manifest().releases[0])
  const failed = run(['--refresh'], { MOVE_TAG: '1', FAIL_FETCH: 'commits/0.9.9' }, 1)
  assert.ok(failed.some(p => p.startsWith('compare/')))
  for (const [name, contents] of originals) assert.equal(readFileSync(join(data, name), 'utf8'), contents)
  assert.deepEqual(run(['--check'], { OFFLINE: '1' }), [])

  const refreshed = run(['--refresh'], { MOVE_TAG: '1' })
  assert.equal(refreshed.filter(p => p.startsWith('compare/')).length, 1)
  const entry = manifest().releases[0]
  const next = JSON.parse(readFileSync(fileFor(entry), 'utf8'))
  assert.equal(next.headSha, 'a'.repeat(40))
  assert.equal(entry.snapshot, 'data/release-photo-' + entry.tag + '-' + next.baseSha + '-' + next.headSha + '.json')
  assert.notEqual(fileFor(entry), old)
  assert.deepEqual(run(['--check'], { OFFLINE: '1' }), [])
})

test('refresh removes a retired snapshot only after success and preserves unlisted files', t => {
  const { run, manifest, data, fileFor } = makeWorkspace(t)
  run()
  const index = manifest()
  const retired = { ...index.releases.at(-1), tag: '0.9.8', base: '0.9.7' }
  const snapshot = JSON.parse(readFileSync(fileFor(index.releases.at(-1)), 'utf8'))
  Object.assign(snapshot, {
    tag: retired.tag, base: retired.base,
    compareUrl: 'https://github.com/langgenius/dify/compare/0.9.7...0.9.8'
  })
  index.releases.push(retired)
  writeFileSync(fileFor(retired), JSON.stringify(snapshot))
  writeFileSync(join(data, 'release-photos.json'), JSON.stringify(index))
  const unlisted = join(data, 'release-photo-0.9.5.json')
  writeFileSync(unlisted, 'unlisted fixture')

  run(['--refresh'], { FAIL_FETCH: 'commits/0.9.9' }, 1)
  assert.deepEqual(manifest(), index)
  assert.deepEqual(JSON.parse(readFileSync(fileFor(retired), 'utf8')), snapshot)
  assert.equal(readFileSync(unlisted, 'utf8'), 'unlisted fixture')

  run(['--refresh'])
  assert.equal(manifest().releases.some(item => item.tag === retired.tag), false)
  assert.throws(() => statSync(fileFor(retired)), { code: 'ENOENT' })
  assert.equal(readFileSync(unlisted, 'utf8'), 'unlisted fixture')
})
