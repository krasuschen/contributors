import assert from 'node:assert/strict'
import test from 'node:test'
import { createGraduationScenes } from '../src/graduation-scenes.js'

test('older scene links select the grouped views, and mode changes preserve release context', t => {
  const nodes = new Map()
  function node(id) {
    if (!nodes.has(id)) {
      nodes.set(id, Object.assign(new EventTarget(), { dataset: {}, contains: () => false, prepend() {}, before() {} }))
    }
    return nodes.get(id)
  }
  function control(key, id, panel, value) {
    const button = node(id)
    button.dataset[key] = value
    const attributes = new Map([['aria-controls', panel]])
    button.getAttribute = name => attributes.get(name)
    button.setAttribute = (name, val) => attributes.set(name, val)
    return button
  }
  const tabs = ['community', 'premiere', 'relay'].map(view => control('view', view + '-tab', view + '-view', view))
  const [plaza, photo] = [control('mode', 'plaza-mode', 'wander-view', 'plaza'), control('mode', 'photo-mode', 'photo-view', 'photo')]
  node('scene-tabs').querySelectorAll = () => tabs
  node('scene-modes').querySelectorAll = () => [plaza, photo]

  const url = new URL('https://example.org/graduation.html?release=1.0.0&lang=ja&scene=premiere')
  const history = { state: null, pushState(state, _, next) { this.state = state; url.href = next.href } }
  for (const [key, value] of Object.entries({
    document: { getElementById: node }, location: url, history,
    matchMedia: () => Object.assign(new EventTarget(), { matches: false })
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key])
  }

  const scenes = createGraduationScenes({ language: 'ja' })
  scenes.restoreLocation()
  assert.equal(node('premiere-view').hidden, false)
  url.searchParams.set('review', 'list')
  node('relay-tab').dispatchEvent(new Event('click'))
  assert.equal(url.search, '?release=1.0.0&lang=ja&scene=relay')
  assert.equal(node('relay-tab').getAttribute('aria-selected'), 'true')
  assert.equal(node('premiere-view').hidden, true)

  node('community-tab').dispatchEvent(new Event('click'))
  assert.equal(plaza.getAttribute('aria-pressed'), 'true')
  photo.dispatchEvent(new Event('click'))
  assert.equal(node('community-tab').getAttribute('aria-selected'), 'true')
  assert.equal(photo.getAttribute('aria-pressed'), 'true')
  assert.equal(url.searchParams.get('scene'), 'photo')
  node('premiere-tab').dispatchEvent(new Event('click'))
  node('community-tab').dispatchEvent(new Event('click'))
  assert.equal(url.searchParams.get('scene'), 'photo')

  url.searchParams.delete('scene')
  history.state.graduationPhotoView = true
  scenes.restoreLocation()
  assert.equal(photo.getAttribute('aria-pressed'), 'true')
  history.state = null
  scenes.restoreLocation()
  assert.equal(plaza.getAttribute('aria-pressed'), 'true')
})
