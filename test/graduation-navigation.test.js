import assert from 'node:assert/strict'
import test from 'node:test'
import { createGraduationScenes } from '../src/graduation-scenes.js'

function scenePage(t, scene) {
  const nodes = new Map()
  function node(id) {
    if (!nodes.has(id)) {
      const children = new Set()
      nodes.set(id, Object.assign(new EventTarget(), {
        dataset: {},
        style: { setProperty() {} },
        setAttribute() {},
        focus() { document.activeElement = this },
        scrollIntoView() {},
        contains: child => children.has(child),
        append: (...values) => {
          for (const child of values) {
            for (const host of nodes.values()) host._children?.delete(child)
            children.add(child)
          }
        },
        replaceChildren(...values) { children.clear(); this.append(...values) },
        _children: children,
        prepend() {},
        before() {}
      }))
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
  const tabs = ['community', 'premiere', 'relay', 'aquarium'].map(view => control('view', view + '-tab', view + '-view', view))
  const [plaza, photo] = [control('mode', 'plaza-mode', 'wander-view', 'plaza'), control('mode', 'photo-mode', 'photo-view', 'photo')]
  node('scene-tabs').querySelectorAll = () => tabs
  node('scene-modes').querySelectorAll = () => [plaza, photo]

  const url = new URL('https://example.org/graduation.html?release=1.0.0&lang=ja')
  url.searchParams.set('scene', scene)
  const history = { state: null, pushState(state, _, next) { this.state = state; url.href = next.href } }
  for (const [key, value] of Object.entries({
    document: Object.assign(new EventTarget(), { getElementById: node, createElement: tag => node(Symbol(tag)) }), location: url, history,
    matchMedia: () => Object.assign(new EventTarget(), { matches: false })
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key])
  }

  return { node, url, history, plaza, photo }
}

test('older scene links select the grouped views, and mode changes preserve release context', t => {
  const { node, url, history, plaza, photo } = scenePage(t, 'premiere')
  const scenes = createGraduationScenes({ language: 'ja' })
  scenes.restoreLocation()
  assert.equal(node('premiere-view').hidden, false)
  url.searchParams.set('review', 'list')
  node('relay-tab').dispatchEvent(new Event('click'))
  assert.equal(url.search, '?release=1.0.0&lang=ja&scene=relay')
  assert.equal(node('relay-tab').getAttribute('aria-selected'), 'true')
  assert.equal(node('premiere-view').hidden, true)

  node('aquarium-tab').dispatchEvent(new Event('click'))
  assert.equal(url.search, '?release=1.0.0&lang=ja&scene=aquarium')
  assert.equal(node('aquarium-tab').getAttribute('aria-selected'), 'true')
  assert.equal(node('aquarium-view').hidden, false)
  assert.equal(node('relay-view').hidden, true)
  assert.equal(node('aquarium-view').contains(node('roster-panel')), true)

  node('community-tab').dispatchEvent(new Event('click'))
  assert.equal(node('community-view').contains(node('roster-panel')), true)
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

test('class photo follows the visible release feed and keeps selected PR counts across costume redraws', t => {
  const { node } = scenePage(t, 'photo')
  const labels = [], sheets = []
  const gradient = () => ({ addColorStop() {} })
  const ctx = new Proxy({
    fillText: value => labels.push(value),
    drawImage: sheet => sheets.push(sheet),
    measureText: () => ({ width: 50 }),
    createLinearGradient: gradient,
    createRadialGradient: gradient
  }, { get: (target, key) => target[key] ?? (() => {}) })
  node('stage').getContext = () => ctx
  const hint = () => node('scene-hint').textContent
  const listeners = new Set()
  let state = { status: 'loading', records: [] }
  function publish(status, records) {
    state = { status, records }
    for (const listen of listeners) listen(state)
  }
  const scenes = createGraduationScenes({
    language: 'en',
    subscribeMerges(listen) {
      listeners.add(listen)
      listen(state)
      return () => listeners.delete(listen)
    }
  })
  const atlas = sheet => ({ spriteFor: () => ({ sheet, tile: 0 }) })
  const snapshot = { tag: '1.0.0', repository: 'langgenius/dify',
    contributors: [{ login: 'ada', count: 8 }, { login: 'lin', count: 5 }] }
  scenes.show({ snapshot, atlas: atlas('default') }, 0)
  const [firstListener] = listeners
  const pr = number => ({ number, title: 'Changes in ' + number, mergedAt: '2025-03-01', author: 'lin' })
  publish('pending', [pr(22)])
  assert.ok(!labels.includes('#22'))
  assert.match(hint(), /still being counted/)
  assert.equal(node('photo-pr-summary').hidden, true)
  const trigger = node('lin-row')
  scenes.select(1, true, trigger)
  assert.equal(node('photo-pr-popover').hidden, true)
  publish('ready', [pr(22), pr(21)])
  assert.equal(node('photo-pr-summary').hidden, false)
  assert.match(node('photo-pr-summary-author').textContent, /@lin.*2/)
  assert.equal(node('photo-pr-summary-title').textContent, '#21 · Changes in 21')
  assert.equal(node('photo-pr-summary-more').textContent, '+1')
  assert.equal(node('photo-pr-popover').hidden, false)
  assert.equal(node('photo-pr-first').dataset.number, '21')
  const [later] = node('photo-pr-others')._children
  assert.equal([...later._children][0].dataset.number, '22')
  node('photo-pr-close').dispatchEvent(new Event('click'))
  assert.equal(document.activeElement, trigger)
  labels.length = 0
  scenes.show({ snapshot, atlas: atlas('claimed') }, 1)
  assert.deepEqual([...listeners], [firstListener])
  assert.ok(sheets.includes('claimed') && labels.includes('#21'))
  assert.ok(!labels.includes('#22'))
  assert.equal(node('photo-pr-popover').hidden, true)
  node('photo-pr-summary').dispatchEvent(new Event('click'))
  assert.equal(node('photo-pr-popover').hidden, false)
  publish('ready', [pr(22), pr(21), { ...pr(50), mergedAt: '2025-02-01' }])
  assert.equal(node('photo-pr-first').dataset.number, '50')
  node('photo-pr-close').dispatchEvent(new Event('click'))
  assert.equal(document.activeElement, node('photo-pr-summary'))
  scenes.select(0, true)
  assert.equal(node('photo-pr-summary').hidden, true)
  assert.equal(node('photo-pr-popover').hidden, true)
  assert.match(hint(), /@ada.*0/)

  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(listeners.size, 0)
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(listeners.size, 1)
  const [previousReleaseListener] = listeners
  state = { status: 'loading', records: [] }
  labels.length = 0
  scenes.show({ snapshot: { ...snapshot, tag: '1.1.0' }, atlas: atlas('claimed') }, 1)
  previousReleaseListener({ status: 'ready', records: [pr(22)] })
  assert.match(hint(), /still being counted/)
  assert.ok(!labels.includes('#22'))
  publish('ready', [])
  assert.match(hint(), /@lin.*0/)
  scenes.clear()
  assert.equal(listeners.size, 0)
})
