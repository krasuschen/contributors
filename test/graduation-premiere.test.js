import test from 'node:test'
import assert from 'node:assert/strict'
import { indexClaims } from '../src/public-claims.js'
import { initial } from '../src/selection.js'
import { createPremiere } from '../src/graduation-premiere.js'
import { chapterSeconds, premiereChapters } from '../src/graduation-premiere-story.js'
import { chronologicalMerges, createPremiereStage, findPremiereAuthor, logoTile } from '../src/graduation-premiere-stage.js'

test('premiere has a stable chronological order and one distinct mosaic tile for every PR', () => {
  const source = [{ number: 8, mergedAt: '2025-02-04' }, { number: 9, mergedAt: '2025-02-02' }, { number: 3, mergedAt: '2025-02-02' }]
  assert.deepEqual(chronologicalMerges(source).map(pr => pr.number), [3, 9, 8])
  assert.equal(source[0].number, 8)
  for (const n of [1, 7, 17, 169, 423]) {
    const tiles = Array.from({ length: n }, (_, i) => logoTile(i, n))
    assert.equal(new Set(tiles.map(t => t.x + ',' + t.y)).size, n)
    assert.ok(Math.abs(tiles.reduce((area, t) => area + t.w * t.h, 0) - 1) < 1e-10)
    assert.ok(tiles.every(t => t.x >= 0 && t.y >= 0 && t.x + t.w <= 1.00001 && t.y + t.h <= 1.00001))
  }
})

test('a PR author uses the correct roster actor after a rename and avoids reused handles', () => {
  const oldName = { seat: { person: { login: 'old-name', githubId: 42 } } }
  const other = { seat: { person: { login: 'new-name', githubId: 91 } } }
  const ids = new Map([['42', oldName], ['91', other]])
  const handles = new Map([['old-name', oldName], ['new-name', other]])
  assert.equal(findPremiereAuthor({ author: 'new-name', authorId: 42 }, ids, handles), oldName)
  assert.equal(findPremiereAuthor({ author: 'new-name', authorId: 77 }, ids, handles), null)
  assert.equal(findPremiereAuthor({ author: 'OLD-NAME' }, ids, handles), oldName)
  assert.ok(!findPremiereAuthor({ author: null }, ids, handles))
})

function installGlobals(t, replacements) {
  for (const [key, value] of Object.entries(replacements)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key])
  }
}

function drawingTest(t) {
  const draws = []
  function canvas() {
    const labels = [], images = []
    const ctx = new Proxy({
      drawImage(...args) { draws.push(args); images.push(args[0]) },
      fillText: value => labels.push(value),
      measureText: () => ({ width: 50 }),
      getImageData(x, y, w, h) {
        const data = new Uint8ClampedArray(w * h * 4)
        // One opaque sign pixel in the shared 399 × 381 cottage layer.
        data[(127 * w + 227) * 4 + 3] = 255
        return { data }
      },
      createRadialGradient: () => ({ addColorStop() {} }),
      createLinearGradient: () => ({ addColorStop() {} })
    }, { get: (obj, key) => obj[key] ?? (() => {}) })
    const element = Object.assign(new EventTarget(), { width: 0, height: 0, labels, images, getContext: () => ctx })
    ctx.canvas = element
    return element
  }
  installGlobals(t, { document: Object.assign(new EventTarget(), { createElement: canvas }) })
  return { draws, canvas }
}

test('premiere exposes only delivered tiles and finishes on the signed class blocks', t => {
  const { draws, canvas } = drawingTest(t)
  const records = [{ number: 1, author: 'a', mergedAt: '2025-03-01' }, { number: 3, author: null, mergedAt: '2025-03-02' }]
  const groups = [{ start: 0, end: 1, featured: [0] }, { start: 1, end: 2, featured: [1] }]
  const snapshot = { tag: '1.0.0', repository: 'langgenius/dify', contributors: [{ login: 'a', count: 1 }] }
  const logo = { naturalWidth: 200, naturalHeight: 89 }
  const stage = createPremiereStage(canvas(), { snapshot, logo, atlas: { spriteFor: () => ({ tile: 1, sheet: 'published' }) } }, 'en')
  stage.setRecords(records, groups)
  stage.draw(0.4)
  assert.equal(stage.recordAt(94, 100), null)
  assert.ok(draws.some(([image]) => image === 'published'))
  stage.draw(1)
  assert.equal(stage.recordAt(94, 100), records[0])
  assert.equal(stage.recordAt(320, 100), null)
  stage.draw(3)
  const finalStill = () => draws.findLast(([image]) => image?.width === 1800 && image.height === 1040)?.[0]
  assert.ok(finalStill().labels.includes('@a'))
  assert.ok(finalStill().labels.includes('#1'))
  assert.ok(!finalStill().images.includes('published'))
  assert.equal(stage.recordAt(655, 40), records[1])
  stage.draw(0.4)
  assert.equal(stage.recordAt(94, 100), null)
  const firstStill = finalStill()
  stage.setRecords([records[0], { ...records[1], author: 'a' }, { number: 2, author: 'a', mergedAt: '2025-03-03' }], [
    groups[0], { ...groups[1], end: 3 }
  ])
  stage.draw(3)
  assert.notEqual(finalStill(), firstStill)
  assert.deepEqual(finalStill().labels.flatMap(label => label.match(/#\d+/g) ?? []), ['#2', '#3'])
})


test('non-roster PR authors deliver in their own outfits and leave the final class blocks to committers', t => {
  const { canvas, draws } = drawingTest(t)
  const atlas = prefix => ({ spriteFor: (login, index, id) => ({ sheet: prefix + '/' + (id ?? login), tile: 0 }) })
  const snapshot = { tag: '1.0.0', repository: 'langgenius/dify', contributors: [{ login: 'committer', githubId: '1', count: 1 }] }
  const stage = createPremiereStage(canvas(), { snapshot, atlas: atlas('roster'), defaultAtlas: atlas('default') }, 'en')
  const prs = [{ number: 1, author: 'former', authorId: 23 }, { number: 2, author: 'former' },
    { number: 3, author: 'renamed', authorId: 23 }, { number: 4, author: null }]
  stage.setRecords(prs, [{ start: 0, end: 3, featured: [0] }, { start: 3, end: 4, featured: [3] }])
  assert.deepEqual(stage.guests, [{ login: 'renamed', githubId: '23' }])
  stage.draw(0.5)
  assert.ok(draws.some(([image]) => image === 'default/23'))
  stage.setGuestAtlas(atlas('claimed'))
  draws.length = 0
  stage.draw(0.6)
  assert.ok(draws.some(([image]) => image === 'claimed/23'))
  draws.length = 0
  stage.draw(2.4)
  assert.ok(draws.some(([image]) => image === 'roster/1'))
  stage.draw(5)
  assert.ok(!draws.some(([image]) => image === 'claimed/23'))
  const photo = draws.findLast(([image]) => image?.width === 1800 && image.height === 1040)[0]
  assert.deepEqual(photo.labels.filter(label => label.startsWith('@')), ['@committer'])
  assert.ok(!photo.images.includes('roster/1'))
})

test('the montage groups all UTC merges into bounded chapters, sampling different authors', () => {
  const data = Array.from({ length: 169 }, (_, i) => ({ author: 'A' + i % 6,
    mergedAt: new Date(Date.UTC(2025, 0, i < 35 ? 1 : i < 90 ? 9 : i < 125 ? 16 : 29, 0, i)).toISOString() }))
  const groups = premiereChapters(data)
  assert.deepEqual(groups.map(({ start, end }) => [start, end]), [[0, 35], [35, 90], [90, 125], [125, 169]])
  assert.equal((groups.length + 1) * chapterSeconds, 15)
  for (const { start, end, featured } of groups) {
    assert.equal(featured.length, 4)
    assert.equal(new Set(featured.map(i => data[i].author)).size, 4)
    assert.ok(featured.every(i => i >= start && i < end))
  }
  assert.deepEqual(premiereChapters([]), [])
  assert.deepEqual(premiereChapters([data[0]]), [{ start: 0, end: 1, featured: [0] }])
  const sameDay = data.map(() => data[0])
  assert.deepEqual(premiereChapters(sameDay).map(g => g.featured.length), [1, 1, 1, 1])
})

test('a complete 169-PR film plays in 15 seconds and chapter controls open the shared PR browser', async t => {
  const { canvas, draws } = drawingTest(t)
  let scheduled, listener, subscriptions = 0, stops = 0
  const opened = []
  const browserVisits = []
  installGlobals(t, {
    window: { matchMedia: () => Object.assign(new EventTarget(), { matches: false }) },
    requestAnimationFrame: fn => { scheduled = fn; return 1 },
    cancelAnimationFrame: () => { scheduled = null }
  })
  class Element extends EventTarget {
    dataset = {}
    children = []
    value = ''
    append(...nodes) { this.children.push(...nodes) }
    replaceChildren(...nodes) { this.children = nodes }
    setAttribute() {}
    contains() { return false }
    closest() { return this }
  }
  const make = document.createElement
  document.createElement = tag => tag === 'canvas' ? make() : new Element()
  const controls = new Map()
  function get(selector) {
    if (!controls.has(selector)) controls.set(selector, new Element())
    return controls.get(selector)
  }
  const surface = canvas()
  surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1200, height: 700 })
  controls.set('canvas', surface)
  const title = get('.premiere-title'), cta = get('.premiere-reviews'), play = get('.premiere-play')
  const slider = get('input[type="range"]')
  get('.premiere-speed').value = '1'
  const host = { querySelector: get, querySelectorAll: () => [get('prev'), get('next')], replaceChildren() {} }
  const premiere = createPremiere(host, { language: 'en', onHouse: (...args) => browserVisits.push(args), onReview: (...args) => opened.push(args),
    subscribeMerges(fn) { subscriptions++; listener = fn; fn({ status: 'loading', records: [] }); return () => { stops++ } }
  })
  const snapshot = { repository: 'langgenius/dify', tag: '1.0.0', contributors: [{ login: 'dev', count: 1 }] }
  const atlas = name => ({ simplified: true, spriteFor: () => ({ sheet: name, tile: 0 }) })
  const fallback = atlas('default')
  premiere.show({ snapshot, atlas: fallback, defaultAtlas: fallback })
  premiere.setActive(true)
  const prs = Array.from({ length: 169 }, (_, i) => ({ number: i + 1, title: 'Change', author: 'dev', mergedAt: '2025-01-15' }))
  Object.assign(prs[105], { author: 'old-guest', authorId: '23' })
  listener({ status: 'pending', records: prs.slice(0, 16) })
  assert.equal(get('.premiere-player').hidden, true)
  assert.equal(get('.premiere-feature').hidden, false)
  cta.dispatchEvent(new Event('click'))
  assert.deepEqual(browserVisits.pop(), [cta, undefined])
  title.dispatchEvent(new Event('click'))
  assert.deepEqual(opened.at(-1), [prs[0], title])

  listener({ status: 'ready', records: prs })
  assert.equal(slider.max, '15')
  assert.equal(play.textContent, 'Play · 15s')
  get('next').dispatchEvent(new Event('click'))
  assert.equal(slider.value, '3')
  get('prev').dispatchEvent(new Event('click'))
  assert.equal(slider.value, '0')
  cta.dispatchEvent(new Event('click'))
  assert.deepEqual(browserVisits.pop(), [cta, prs.slice(0, 42).map(pr => pr.number)])

  slider.value = '7'
  slider.dispatchEvent(new Event('input'))
  play.dispatchEvent(new Event('click'))
  const claims = indexClaims([{ login: 'renamed-guest', githubId: '23', figure: initial }])
  premiere.show({ snapshot, atlas: atlas('published'), defaultAtlas: fallback, assetBase: '/', claims })
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(draws.some(([image]) => image?.width === 144 && image.height === 168))
  assert.equal(subscriptions, 1)
  assert.equal(stops, 0)
  assert.equal(play.textContent, 'Pause')
  assert.ok(draws.some(([image]) => image === 'published'))
  // The middle shot zooms around the cottage. Its sign pauses playback and opens the cottage.
  const hitCottage = (x, y) => surface.dispatchEvent(Object.assign(new Event('click'), { clientX: x, clientY: y }))
  hitCottage(900, 175)
  assert.equal(browserVisits.length, 0)
  assert.equal(play.textContent, 'Pause')
  hitCottage(900.25 * 1.31 - 243, 175.25 * 1.31 - 42)
  assert.equal(browserVisits.length, 1)
  assert.equal(scheduled, null)
  assert.equal(controls.get('input[type="range"]').value, '7')
  title.dispatchEvent(new Event('click'))
  assert.equal(scheduled, null)
  assert.equal(slider.value, '7')
  assert.deepEqual(opened.at(-1), [prs[85], title])

  slider.value = '0'
  slider.dispatchEvent(new Event('input'))
  // The current author and ticket share the same local action as the title.
  surface.dispatchEvent(Object.assign(new Event('click'), { clientX: 600, clientY: 635 }))
  assert.deepEqual(opened.at(-1), [prs[0], surface])
  play.dispatchEvent(new Event('click'))
  scheduled(0)
  scheduled(15000)
  assert.equal(scheduled, null)
  assert.equal(play.textContent, 'Play again')
  assert.equal(get('.premiere-count').textContent, 'Class photo')
  hitCottage(900, 175)
  assert.equal(browserVisits.length, 1) // The cottage has left the frame.
  cta.dispatchEvent(new Event('click'))
  assert.deepEqual(browserVisits.at(-1), [cta, undefined])

  premiere.setActive(false)
  assert.equal(stops, 1)
  premiere.setActive(true)
  listener({ status: 'ready', records: [] })
  assert.equal(get('.premiere-player').hidden, true)
  listener({ status: 'ready', records: prs.slice(0, 1) })
  assert.equal(slider.max, '6')
  get('next').dispatchEvent(new Event('click'))
  assert.equal(get('.premiere-count').textContent, 'Class photo')
  get('prev').dispatchEvent(new Event('click'))
  assert.match(title.textContent, /#1 /)
  premiere.dispose()
})
