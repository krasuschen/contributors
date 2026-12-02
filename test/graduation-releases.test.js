import test from 'node:test'
import assert from 'node:assert/strict'
import { photoReleases, releaseBase, releasePullRequests } from '../src/graduation-releases.js'

const repo = 'org/project'
function release(tag_name, day, attributes = {}) {
  return { tag_name, published_at: '2025-02-' + String(day).padStart(2, '0') + 'T00:00:00Z', ...attributes }
}

test('selects the latest three published stable semver tags plus historical releases without duplicates', () => {
  const records = [
    release('2.3.0', 5), release('2.0.0', 6), release('1.0.1', 1), release('1.0.0', 2),
    release('v1.10.0', 7), release('2.4.0-rc.1', 22), release('custom', 23),
    release('2.4.0', 20, { prerelease: true }), release('2.9.9', 21, { draft: true }),
    release('v1.8.8', 3), release('v1.9.9', 17, { published_at: null })
  ]
  assert.deepEqual(photoReleases(records).map(item => item.tag_name), ['v1.10.0', '2.0.0', '2.3.0', '1.0.0', '1.0.1'])
  assert.equal(photoReleases(records.slice(0, 4)).length, 4)
})

test('honors same-repository Full Changelog explicitly ending at the selected tag', () => {
  const target = release('v1.10.0', 16, {
    body: 'See https://github.com/org/project/compare/main...v1.10.0\n**Full Changelog:** [changes](https://github.com/ORG/project/compare/v1.0.0...v1.10.0)'
  })
  assert.equal(releaseBase(repo, target, [release('v1.9.9', 7)]), 'v1.0.0')
})

test('falls back to the numerically nearest published stable predecessor that existed at the time', () => {
  const target = release('v1.10.0', 16, { body:
    '**Full Changelog**: https://github.com/org/other/compare/main...v1.10.0\n' +
    '**Full Changelog**: https://github.com/org/project/compare/main...v2.0.0\n' +
    '**Full Changelog**: https://github.com/org/project/compare/other:main...v1.10.0'
  })
  const earlier = [release('1.2.10', 12), release('v1.9.8', 10), release('v1.9.9', 18), release('v1.10.0-rc.2', 15)]
  assert.equal(releaseBase(repo, target, earlier), 'v1.9.8')
  assert.throws(() => releaseBase(repo, release('1.0.0', 1), earlier), /No published comparison/)
})

test('uses only same-repository rendered PR hrefs, including GitHub-resolved shorthand', () => {
  const result = releasePullRequests(repo, {
    body: 'See #44864, #89, and #11.',
    body_html: '<a href="https://github.com/org/project/pull/44864">#44864</a>' +
      '<a href="https://github.com/org/project/issues/89">#89</a>' +
      '<a href="https://github.com/other/project/pull/11">other/project#11</a>' +
      '<code>href="https://github.com/org/project/pull/9"</code>' +
      '<a href="https://github.com/org/project/pull/44864#discussion">again</a>'
  })
  assert.deepEqual(result, [{ number: 44864, url: 'https://github.com/org/project/pull/44864' }])
})

test('fallback reads explicit raw PR URLs and never infers a PR from an ambiguous #number', () => {
  const result = releasePullRequests(repo, { body: '[example](https://github.com/org/project/pull/12), #13' })
  assert.deepEqual(result, [{ number: 12, url: 'https://github.com/org/project/pull/12' }])
})
