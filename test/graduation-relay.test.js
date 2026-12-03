import assert from 'node:assert/strict'
import test from 'node:test'
import { createRelay } from '../src/graduation-relay.js'
import { pairRelayMembers, relayDefaultTag, relayPose } from '../src/graduation-relay-stage.js'

test('relay pairs known GitHub IDs across renames, separates reused handles and supports historic snapshots', () => {
  const before = [
    { login: 'same', githubId: 1 }, { login: 'reused', githubId: 2 },
    { login: 'LEGACY' }, { login: 'disappeared', githubId: 5 }, { login: 'moved' }
  ]
  const after = [
    { login: 'reused', githubId: '3' }, { login: 'moved', githubId: '1' },
    { login: 'legacy', githubId: '4' }
  ]
  assert.deepEqual(pairRelayMembers(before, after), [
    { from: 0, to: 1 }, { from: 1, to: undefined }, { from: 2, to: 2 },
    { from: 3, to: undefined }, { from: 4, to: undefined }, { to: 0 }
  ])
  assert.equal(pairRelayMembers([{ login: 'a', githubId: '1' }, { login: 'a', githubId: '2' }], [{ login: 'a' }]).length, 3)
})

test('relay starts from the declared base, an adjacent release, or no comparison in a one-release catalog', () => {
  const releases = ['2.0.0', '1.2.0', '1.0.0'].map(tag => ({ tag }))
  assert.equal(relayDefaultTag(releases, { tag: '2.0.0', base: '1.0.0' }), '1.0.0')
  assert.equal(relayDefaultTag(releases, { tag: '2.0.0', base: 'not-published' }), '1.2.0')
  assert.equal(relayDefaultTag(releases, releases[2]), '1.2.0')
  assert.equal(relayDefaultTag([releases[2]], releases[2]), undefined)
})

test('relay shares ranked endpoints and preserves the returning contributor’s published outfit during playback', () => {
  const from = { x: 500, y: 390, h: 90, sprite: 'default' }
  const to = { x: 900, y: 905, h: 150, sprite: 'published' }
  for (const [fraction, seat] of [[0, from], [1, to]]) {
    const pose = relayPose({ from, to }, fraction, true)
    assert.deepEqual([pose.x, pose.y, pose.h, pose.opacity, pose.sprite], [seat.x, seat.y, seat.h, 1, 'published'])
  }
  const halfway = relayPose({ from, to }, 0.5, true)
  assert.ok(halfway.x > from.x && halfway.x < to.x)
  assert.equal(relayPose({ to }, 0, true).opacity, 0)
  assert.equal(relayPose({ from }, 1, true).opacity, 0)
})

test('relay lazily loads only the chosen comparison and ignores a late result after switching scenes', async t => {
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} })
  }, { get: (object, key) => object[key] ?? (() => {}) })
  class Element extends EventTarget {
    value = ''
    replaceChildren(...children) { this.children = children }
    getContext() { return ctx }
    setAttribute() {}
  }
  const doc = new EventTarget()
  doc.createElement = () => new Element()
  const host = new Element(), fields = new Map()
  host.querySelector = selector => {
    if (!fields.has(selector)) fields.set(selector, new Element())
    return fields.get(selector)
  }
  const browser = { document: doc, Option: class { constructor(label, value) { Object.assign(this, { label, value }) } },
    cancelAnimationFrame() {}, matchMedia: () => Object.assign(new EventTarget(), { matches: true }) }
  for (const [name, value] of Object.entries(browser)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => prior ? Object.defineProperty(globalThis, name, prior) : delete globalThis[name])
  }
  const requests = []
  let selected
  const relay = createRelay(host, {
    language: 'en', onMember: value => { selected = value },
    loadSnapshot(entry, repo, signal) {
      return new Promise(resolve => requests.push({ tag: entry.tag, repo, signal, resolve }))
    }
  })
  const repo = 'langgenius/dify'
  const snapshot = { tag: 'v3', base: 'v2', repository: repo, contributors: [{ login: 'same', count: 9 }] }
  const atlas = { spriteFor: () => ({ sheet: {}, tile: 0 }) }
  const data = { snapshot, releases: ['v3', 'v2', 'v1'].map(tag => ({ tag })), atlas, defaultAtlas: atlas,
    claims: { byId: new Map(), byLogin: new Map() } }
  relay.show(data)
  assert.equal(requests.length, 0)
  relay.setActive(true)
  assert.equal(requests[0].tag, 'v2')
  const origin = fields.get('[data-from]')
  origin.value = 'v1'
  origin.dispatchEvent(new Event('change'))
  assert.equal(requests[0].signal.aborted, true)
  assert.equal(requests[1].tag, 'v1')
  const answer = (tag, count) => ({ snapshot: { tag, repository: repo, contributors: [{ login: 'same', count }, { login: 'older', count: 1 }] } })
  requests[1].resolve(answer('v1', 2))
  await new Promise(setImmediate)
  assert.equal(fields.get('output').textContent, 'v1 · 2 commits  →  v3 · 9 commits')
  assert.equal(fields.get('[data-status]').textContent, '1 in both photos · 1 only in the comparison release · 0 only in this release')
  const people = fields.get('[data-person]')
  people.value = '1'
  people.dispatchEvent(new Event('change'))
  assert.equal(fields.get('output').textContent, 'v1 · 1 commit  →  v3 · 0 commits')
  assert.equal(selected, undefined)
  const slider = fields.get('input')
  slider.value = '480'
  slider.dispatchEvent(new Event('input'))
  relay.show({ ...data, claims: { byId: new Map(), byLogin: new Map() } })
  await new Promise(setImmediate)
  assert.equal(slider.value, '480')
  assert.equal(people.value, '1')
  assert.equal(requests.length, 2)
  relay.select(0)
  assert.equal(people.value, '0')
  assert.equal(selected, undefined)
  people.dispatchEvent(new Event('change'))
  assert.equal(selected, 0)
  requests[0].resolve(answer('v2', 47))
  await new Promise(setImmediate)
  assert.match(fields.get('output').textContent, /v1 · 2 commits/)
  const play = fields.get('[data-play]')
  play.dispatchEvent(new Event('click'))
  assert.equal(fields.get('input').value, '1000') // Reduced motion jumps to the ending photo.
  origin.value = 'v2'
  origin.dispatchEvent(new Event('change'))
  relay.setActive(false)
  assert.equal(requests[2].signal.aborted, true)
  relay.dispose()
})
