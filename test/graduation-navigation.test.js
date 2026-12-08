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
        replaceChildren(...values) { children.clear(); this.append(...values); this.firstElementChild = values[0] },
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

test('contributor blocks work without figures and keep the latest verified PRs across costume updates', t => {
  const { node, plaza, photo } = scenePage(t, 'photo')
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
  const reviews = []
  const scenes = createGraduationScenes({
    language: 'en',
    onReview(pr, button) { reviews.push([pr.number, button]) },
    subscribeMerges(listen) {
      listeners.add(listen)
      listen(state)
      return () => listeners.delete(listen)
    }
  })
  const atlas = sheet => ({ spriteFor: () => ({ sheet, tile: 0 }) })
  const snapshot = { tag: '1.0.0', repository: 'langgenius/dify',
    contributors: [{ login: 'ada', count: 8 }, { login: 'lin', count: 5 }] }
  scenes.show({ snapshot }, 0)
  assert.equal(node('photo-view').hidden, false)
  assert.equal(node('member-portrait').hidden, true)
  assert.equal(node('download').disabled, false)
  assert.match(hint(), /block/)
  plaza.dispatchEvent(new Event('click'))
  assert.equal(node('stage-state').dataset.kind, 'loading')
  scenes.show({ snapshot, atlas: null }, 0)
  assert.equal(node('stage-state').dataset.kind, 'error')
  assert.equal(node('wander-view').hidden, true)
  photo.dispatchEvent(new Event('click'))
  assert.equal(node('stage-state').hidden, true)
  assert.equal(node('photo-view').hidden, false)
  assert.equal(node('download').disabled, false)
  const [firstListener] = listeners
  const pr = number => ({ number, title: 'Changes in ' + number, mergedAt: '2025-03-01', author: 'lin' })
  publish('pending', [pr(22)])
  assert.ok(!labels.includes('#22'))
  assert.match(hint(), /Checking recent merges/)
  const panel = node('photo-pr-popover'), rows = () => [...node('photo-pr-records')._children]
  assert.equal(panel.hidden, true)
  const trigger = node('lin-row')
  scenes.select(1, true, trigger)
  assert.equal(panel.hidden, true)
  publish('ready', [pr(22), pr(21), { ...pr(50), mergedAt: '2025-02-01' }])
  assert.equal(panel.hidden, false)
  assert.equal(panel.dataset.open, 'true')
  assert.match(node('photo-pr-author').textContent, /@lin/)
  assert.deepEqual(rows().map(row => row.dataset.number), ['22', '21'])
  const [latest, second] = rows()
  assert.equal([...latest._children][1], 'Changes in 22')
  latest.dispatchEvent(new Event('click'))
  second.dispatchEvent(new Event('click'))
  assert.deepEqual(reviews, [[22, latest], [21, second]])
  node('photo-pr-close').dispatchEvent(new Event('click'))
  assert.equal(document.activeElement, trigger)
  labels.length = 0
  scenes.show({ snapshot, atlas: atlas('claimed') }, 1)
  assert.deepEqual([...listeners], [firstListener])
  assert.ok(!sheets.includes('claimed'))
  assert.ok(labels.includes('@lin'))
  assert.equal(node('member-portrait').hidden, true)
  assert.equal(panel.dataset.open, 'false')
  assert.deepEqual(rows(), [latest, second])
  const portrait = node('member-portrait')
  portrait.getContext = () => ctx
  node('premiere-tab').dispatchEvent(new Event('click'))
  assert.equal(portrait.hidden, false)
  assert.ok(sheets.includes('claimed'))
  photo.dispatchEvent(new Event('click'))
  assert.equal(portrait.hidden, true)
  second.focus()
  publish('ready', [pr(22), pr(21), { ...pr(19), mergedAt: '2025-04-01' }])
  assert.deepEqual(rows().map(row => row.dataset.number), ['19', '22'])
  assert.equal(document.activeElement, rows()[0])
  scenes.select(0, true)
  assert.equal(panel.hidden, true)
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
  assert.match(hint(), /Checking recent merges/)
  assert.ok(!labels.includes('#22'))
  publish('ready', [])
  assert.match(hint(), /@lin.*0/)
  scenes.clear()
  assert.equal(listeners.size, 0)
})
