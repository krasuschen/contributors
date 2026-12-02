import test from 'node:test'
import assert from 'node:assert/strict'
import { indexClaims } from '../src/public-claims.js'
import { initial } from '../src/selection.js'
import { createPremiere } from '../src/graduation-premiere.js'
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
    const ctx = new Proxy({
      drawImage: (...args) => draws.push(args),
      measureText: () => ({ width: 50 }),
      createRadialGradient: () => ({ addColorStop() {} }),
      createLinearGradient: () => ({ addColorStop() {} })
    }, { get: (obj, key) => obj[key] ?? (() => {}) })
    const element = Object.assign(new EventTarget(), { width: 0, height: 0, getContext: () => ctx })
    ctx.canvas = element
    return element
  }
  installGlobals(t, { document: Object.assign(new EventTarget(), { createElement: canvas }) })
  return { draws, canvas }
}

test('premiere exposes only delivered tiles and finishes on the real class photograph', t => {
  const { draws, canvas } = drawingTest(t)
  const records = [{ number: 1, author: 'a' }, { number: 3, author: null }]
  const snapshot = { tag: '1.0.0', repository: 'langgenius/dify', contributors: [{ login: 'a', count: 1 }] }
  const logo = { naturalWidth: 200, naturalHeight: 89 }
  const stage = createPremiereStage(canvas(), { snapshot, logo, atlas: { spriteFor: () => ({ tile: 1, sheet: 'published' }) } }, 'en')
  stage.setRecords(records)
  stage.draw(0.4)
  assert.equal(stage.recordAt(94, 100), null)
  assert.ok(draws.some(([image]) => image === 'published'))
  stage.draw(1)
  assert.equal(stage.recordAt(94, 100), records[0])
  assert.equal(stage.recordAt(320, 100), null)
  stage.draw(3)
  assert.ok(draws.some(([image]) => image?.width === 1800 && image.height === 1040))
  assert.equal(stage.recordAt(655, 40), records[1])
  stage.draw(0.4)
  assert.equal(stage.recordAt(94, 100), null)
})


test('non-roster PR authors deliver in their own outfits and keep ranked photo seats exclusive to committers', t => {
  const { canvas, draws } = drawingTest(t)
  const atlas = prefix => ({ spriteFor: (login, index, id) => ({ sheet: prefix + '/' + (id ?? login), tile: 0 }) })
  const snapshot = { tag: '1.0.0', repository: 'langgenius/dify', contributors: [{ login: 'committer', githubId: '1', count: 1 }] }
  const stage = createPremiereStage(canvas(), { snapshot, atlas: atlas('roster'), defaultAtlas: atlas('default') }, 'en')
  stage.setRecords([{ number: 1, author: 'former', authorId: 23 }, { number: 2, author: 'former' },
    { number: 3, author: 'renamed', authorId: 23 }, { number: 4, author: null }])
  assert.deepEqual(stage.guests, [{ login: 'renamed', githubId: '23' }])
  stage.draw(0.5)
  assert.ok(draws.some(([image]) => image === 'default/23'))
  stage.setGuestAtlas(atlas('claimed'))
  draws.length = 0
  stage.draw(1.4)
  assert.ok(draws.some(([image]) => image === 'claimed/23'))
  draws.length = 0
  stage.draw(3.5)
  stage.draw(5)
  assert.ok(draws.some(([image]) => image === 'roster/1'))
  assert.ok(!draws.some(([image]) => image === 'claimed/23'))
})

test('delayed claims keep the same premiere feed and continue playing the selected PR', async t => {
  const { canvas, draws } = drawingTest(t)
  let scheduled, listener, subscriptions = 0, stops = 0
  installGlobals(t, {
    window: { matchMedia: () => Object.assign(new EventTarget(), { matches: false }) },
    requestAnimationFrame: fn => { scheduled = fn; return 1 },
    cancelAnimationFrame: () => { scheduled = null }
  })
  const controls = new Map()
  function control(selector) {
    if (!controls.has(selector)) controls.set(selector, Object.assign(new EventTarget(), { setAttribute() {} }))
    return controls.get(selector)
  }
  controls.set('canvas', canvas())
  control('.premiere-speed').value = '1'
  const host = { querySelector: control, querySelectorAll: () => [control('prev'), control('next')], replaceChildren() {} }
  const premiere = createPremiere(host, { language: 'en', onReview() {},
    subscribeMerges(fn) { subscriptions++; listener = fn; fn({ status: 'loading', records: [] }); return () => { stops++ } }
  })
  const snapshot = { repository: 'langgenius/dify', tag: '1.0.0', contributors: [{ login: 'dev', count: 1 }] }
  const atlas = name => ({ simplified: true, spriteFor: () => ({ sheet: name, tile: 0 }) })
  const fallback = atlas('default')
  premiere.show({ snapshot, atlas: fallback, defaultAtlas: fallback })
  premiere.setActive(true)
  const prs = Array.from({ length: 169 }, (_, i) => ({ number: i + 1, title: 'Change', author: 'dev',
    mergedAt: '2025-01-15', url: 'https://github.com/langgenius/dify/pull/' + (i + 1) }))
  Object.assign(prs[105], { author: 'old-guest', authorId: '23' })
  listener({ status: 'pending', records: prs.slice(0, 16) })
  assert.equal(control('.premiere-player').hidden, true)
  listener({ status: 'ready', records: prs })
  control('input').value = '105'
  control('input').dispatchEvent(new Event('input'))
  control('.premiere-play').dispatchEvent(new Event('click'))
  assert.equal(control('a').href, prs[105].url)
  const claims = indexClaims([{ login: 'renamed-guest', githubId: '23', figure: initial }])
  premiere.show({ snapshot, atlas: atlas('published'), defaultAtlas: fallback, assetBase: '/', claims })
  await new Promise(resolve => setImmediate(resolve))
  assert.ok(draws.some(([image]) => image?.width === 144 && image.height === 168))
  assert.equal(subscriptions, 1)
  assert.equal(stops, 0)
  assert.equal(control('.premiere-play').textContent, 'Pause')
  assert.equal(control('a').href, prs[105].url)
  assert.ok(draws.some(([image]) => image === 'published'))
  for (let now = 10; now <= 1100; now += 100) scheduled(now)
  assert.equal(control('a').href, prs[106].url)
  premiere.setActive(false)
  assert.equal(stops, 1)
  assert.equal(scheduled, null)
  premiere.setActive(true)
  listener({ status: 'ready', records: [] })
  assert.equal(control('.premiere-player').hidden, true)
  listener({ status: 'ready', records: prs.slice(0, 1) })
  control('input').value = '0'
  control('input').dispatchEvent(new Event('input'))
  control('next').dispatchEvent(new Event('click'))
  assert.equal(control('.premiere-count').textContent, 'Class photo')
  control('prev').dispatchEvent(new Event('click'))
  assert.equal(control('a').href, prs[0].url)
  premiere.dispose()
})
