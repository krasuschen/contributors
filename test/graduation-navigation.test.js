import assert from 'node:assert/strict'
import test from 'node:test'
import { createGraduationScenes } from '../src/graduation-scenes.js'

test('release navigation and scene tabs share the active scene before the roster is ready', t => {
  const nodes = new Map()
  function node(id) {
    if (!nodes.has(id)) nodes.set(id, new EventTarget())
    return nodes.get(id)
  }
  const tabs = ['plaza', 'photo', 'premiere', 'relay'].map(scene => {
    const tab = node(scene + '-tab')
    tab.dataset = { scene }
    const attributes = new Map([['aria-controls', scene + '-view']])
    tab.getAttribute = key => attributes.get(key)
    tab.setAttribute = (key, value) => attributes.set(key, value)
    return tab
  })
  node('scene-tabs').querySelectorAll = () => tabs
  const url = new URL('https://example.org/graduation.html?release=1.0.0&lang=ja&scene=premiere')
  const history = { state: null, replaceState(state, _, next) { this.state = state; url.href = next.href } }
  for (const [key, value] of Object.entries({
    document: { getElementById: node }, location: url, history,
    matchMedia: () => Object.assign(new EventTarget(), { matches: false })
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key])
  }

  const changes = []
  const scenes = createGraduationScenes({ language: 'ja', onSceneChange: () => changes.push(scenes.current) })
  scenes.restoreLocation()
  assert.equal(node('premiere-view').hidden, false)
  // In-page navigation keeps release and language, and leaves an unresolved review route.
  url.searchParams.set('review', 'list')
  node('relay-tab').dispatchEvent(new Event('click'))
  assert.equal(url.search, '?release=1.0.0&lang=ja&scene=relay')
  assert.equal(node('relay-tab').getAttribute('aria-selected'), 'true')
  assert.equal(node('premiere-view').hidden, true)

  // Back/forward also supports older photo history entries with no scene parameter.
  url.searchParams.delete('scene')
  history.state.graduationPhotoView = true
  scenes.restoreLocation()
  assert.equal(node('photo-view').hidden, false)
  history.state = null
  scenes.restoreLocation()
  assert.deepEqual(changes, ['premiere', 'relay', 'photo', 'plaza'])
})
