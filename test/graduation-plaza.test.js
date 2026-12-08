import assert from 'node:assert/strict'
import test from 'node:test'
import { createGraduationPlaza } from '../src/graduation-plaza.js'
import { createPhotoStage, spriteIndex } from '../src/graduation-stage.js'
import { floorPRBlocks } from '../src/graduation-photo-piles.js'
import { tossPullRequest } from '../src/graduation-delivery-art.js'

test('wandering plaza delivers PRs, gathers their participants and releases its animation when paused, hidden or disposed', async t => {
  let seed = 48
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
  const sheet = { width: 1152, height: 1008 }
  const claimedSheet = { width: 1152, height: 168 }
  const atlas = { spriteFor: login => login === 'person179' ? { sheet: claimedSheet, tile: 2 } : { sheet, tile: 0 } }
  let count = 0, positions = [], origin, label, claimedCenter, maskSource
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: text.length * 10 }),
    translate: (x, y) => { origin = [x, y] },
    drawImage(image, ...args) {
      if (args.length === 2 && image.width === 1200) { count = 0; positions = [] }
      if (args.length === 2) maskSource = image
      if (args.length === 8 && (image === sheet || image === claimedSheet)) {
        count++
        positions.push(origin)
        if (image === claimedSheet) {
          assert.deepEqual(args.slice(0, 4), [288, 0, 144, 168])
          claimedCenter = { clientX: origin[0], clientY: origin[1] - args[7] / 2 }
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4)
      if (maskSource === claimedSheet) {
        for (let row = 0; row < h; row++) {
          data.fill(255, (row * w + 288) * 4, (row * w + 432) * 4)
        }
      }
      return { data }
    },
    fillText: (text, x, y) => { label = { text, x, y } }
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  class Canvas extends EventTarget {
    style = { removeProperty() {} }
    getContext() { return ctx }
    getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 700 } }
  }
  const doc = new EventTarget()
  doc.createElement = () => new Canvas()
  const frames = new Map()
  let frameId = 0, visibility, disconnected = false
  const globals = {
    document: doc,
    window: { matchMedia: () => ({ matches: true }) },
    requestAnimationFrame(callback) { frames.set(++frameId, callback); return frameId },
    cancelAnimationFrame(id) { frames.delete(id) },
    IntersectionObserver: class {
      constructor(callback) { visibility = callback }
      observe() {}
      disconnect() { disconnected = true }
    }
  }
  for (const [name, value] of Object.entries(globals)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { configurable: true, value })
    t.after(() => prior ? Object.defineProperty(globalThis, name, prior) : delete globalThis[name])
  }
  const contributors = Array.from({ length: 180 }, (_, i) => ({ login: 'person' + i }))
  const canvas = new Canvas()
  let selected
  const delivered = [], groups = [], listeners = new Set()
  const records = [2, 1].map(number => ({ number, author: 'person0', mergedAt: '2025-02-02T09:00:00Z' }))
  let state = { status: 'pending', records: records.slice(0, 1) }
  const scene = createGraduationPlaza(canvas, atlas, { contributors }, {
    onMember: i => { selected = i },
    onDelivery: record => delivered.push(record?.number ?? null),
    onGathering: group => groups.push(group),
    reviews: {
      forDelivery: async record => record.number === 10 ? [{ login: 'person9', submittedAt: record.mergedAt }] : [],
      cancel() {}
    },
    subscribeMerges(listen) {
      listeners.add(listen)
      listen(state)
      return () => listeners.delete(listen)
    }
  })
  visibility([{ isIntersecting: true }])
  assert.equal(count, 180)
  assert.equal(frames.size, 0) // Reduced motion keeps the scene interactive.
  assert.equal(listeners.size, 0)
  canvas.dispatchEvent(Object.assign(new Event('click'), claimedCenter))
  assert.equal(selected, 179)
  selected = null
  scene.select(179)
  assert.equal(label.text, '@person179')
  const click = Object.assign(new Event('click'), { clientX: label.x, clientY: label.y })
  canvas.dispatchEvent(click)
  assert.equal(selected, 179)

  scene.setPaused(false)
  assert.equal(listeners.size, 1)
  const before = positions
  let time = 1
  function tick() {
    const [id, callback] = frames.entries().next().value
    frames.delete(id)
    callback(time)
    time += 40
  }
  for (let i = 0; i < 125; i++) tick()
  assert.equal(count, 180)
  assert.notDeepEqual(positions, before)
  assert.deepEqual(delivered, []) // A pending page may omit older merges.
  state = { status: 'ready', records }
  for (const listen of listeners) listen(state)
  for (let i = 0; i < 180 && !delivered.length; i++) tick()
  assert.deepEqual(delivered, [1])
  scene.setPaused(true)
  assert.equal(frames.size, 0)
  assert.equal(listeners.size, 0)
  scene.setPaused(false)
  visibility([{ isIntersecting: false }])
  assert.equal(frames.size, 0)
  assert.equal(listeners.size, 0)
  visibility([{ isIntersecting: true }])
  assert.equal(frames.size, 1)
  assert.equal(listeners.size, 1)
  for (let i = 0; i < 180 && delivered.length === 1; i++) tick()
  assert.deepEqual(delivered, [1, 2])
  for (const listen of listeners) listen({ status: 'loading', records: [] })
  assert.deepEqual(delivered, [1, 2, null])

  // The next release opens with a reviewed PR, then two nearby merges. Both
  // groups can finish walking while the cottage continues receiving deliveries.
  state = { status: 'ready', records: [
    { number: 10, author: 'person0', mergedAt: '2025-02-03T06:00:00Z' },
    { number: 11, author: 'person3', mergedAt: '2025-02-03T06:18:00Z' }
  ] }
  for (const listen of listeners) listen(state)
  for (let i = 0; i < 500 && !groups.some(group => group?.kind === 'nearby'); i++) {
    tick()
    await Promise.resolve()
  }
  assert.deepEqual(groups.filter(Boolean).slice(0, 2), [
    { kind: 'review', indices: [0, 9], numbers: [10] },
    { kind: 'nearby', indices: [0, 3], numbers: [10, 11] }
  ])
  assert.deepEqual(delivered.slice(3, 5), [10, 11])
  for (const listen of listeners) listen({ status: 'loading', records: [] })
  assert.equal(groups.at(-1), null)
  scene.dispose()
  assert.equal(frames.size, 0)
  assert.equal(listeners.size, 0)
  assert.equal(disconnected, true)
  selected = null
  canvas.dispatchEvent(click)
  assert.equal(selected, null)
})

test('the numbered PR leaves its walking author’s hand, crests above the street and lands in the slot once', () => {
  let paper, number, arrival
  const ctx = new Proxy({
    translate(x, y) { paper = [x, y] },
    fillText(label) { number = label },
    ellipse(x, y) { arrival = [x, y] }
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  const author = { x: 275, feet: 365, h: 100, flip: true }
  const target = [850, 365]
  const flight = tossPullRequest(ctx, { number: 14412 }, author, target)
  author.x += 100
  flight.paint()
  assert.deepEqual(paper, [252, 325])
  assert.equal(number, '#14412')
  assert.equal(flight.advance(0.75), false)
  flight.paint()
  assert.ok(paper[0] > 252 && paper[0] < target[0])
  assert.ok(paper[1] < 325)
  assert.equal(flight.advance(1), true)
  flight.paint()
  assert.deepEqual(arrival, target)
  assert.equal(flight.finished, false)
  assert.equal(flight.advance(0.5), false)
  assert.equal(flight.finished, true)
})

test('the photo and PNG keep blue and white PR blocks between the claimed figure’s arms', async t => {
  const draws = [], arms = [], blocks = [], labels = []
  let paint = {}
  const saved = []
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    save() { saved.push({ ...paint }) },
    restore() { paint = saved.pop() },
    drawImage(image, x, y, w, h) {
      if (w === 144 && h === 168) draws.push([image, x, y, w, h])
      else arms.push({ image, x, y, handX: paint.x, handY: paint.y, afterBlocks: blocks.length })
    },
    translate(x, y) { Object.assign(paint, { x, y }) },
    fillRect(x, y, w, h) {
      if (w > h && h > 0) Object.assign(paint, { face: this.fillStyle, width: w, height: h })
    },
    fillText(label) {
      labels.push(label)
      if (label.startsWith('#')) {
        blocks.push({ ...paint, figure: draws.length - 1, label, ink: this.fillStyle })
      }
    }
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  const canvas = { getContext: () => ctx }
  const output = { ...canvas, toBlob: (callback, type) => callback(new Blob([], { type })) }
  const previousDoc = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => output } })
  t.after(() => previousDoc ? Object.defineProperty(globalThis, 'document', previousDoc) : delete globalThis.document)
  const contributors = [{ login: 'claimed', count: 3 }, { login: 'other', count: 1 }, { login: 'zero', count: 1 }]
  const silhouette = new Uint8ClampedArray(144 * 30 * 4)
  // Lower outlines of two hands centered at different heights and non-default x positions.
  for (const [left, right, y] of [[32, 36, 23], [108, 114, 18]]) {
    for (let x = left; x <= right; x++) silhouette[(y * 144 + x) * 4 + 3] = 255
  }
  const readTile = t.mock.fn(() => ({ data: silhouette }))
  const custom = { getContext: () => ({ getImageData: readTile }) }
  const atlas = { spriteFor: login => login === 'claimed' ? { sheet: custom, tile: 9 } : { sheet: 'default', tile: 5 } }
  const photo = createPhotoStage(canvas, atlas, { tag: 'v1.0.0', compareUrl: 'https://example.com/compare' })
  // Newest first. An older PR can have a higher number.
  const prolific = [14412, 14527]
  const recordsByMember = [prolific.map(number => ({ number })), [{ number: 100 }], []]
  const note = 'More PRs are being verified.'
  photo.draw(contributors, -1, recordsByMember, note)
  const expected = [[custom, 144, 168, 144, 168], ['default', 720, 0, 144, 168], ['default', 720, 0, 144, 168]]
  assert.deepEqual(draws, expected)
  assert.deepEqual(blocks.map(block => block.figure), [0, 0, 1])
  const [previous, latest] = blocks
  assert.notEqual(previous.x, latest.x)
  assert.ok(previous.y < latest.y)
  assert.deepEqual(blocks.map(({ label, face }) => [label, face]), [
    ['#14527', '#fff'], ['#14412', '#0033ff'], ['#100', '#0033ff']
  ])
  assert.ok(blocks.every(({ face, ink }) => face !== ink))
  const previewBlocks = [...blocks]
  assert.equal(arms.length, 8)
  for (const [index, sheet, before, after] of [[0, custom, 0, 2], [4, 'default', 2, 3]]) {
    const pieces = arms.slice(index, index + 4)
    assert.ok(pieces.every(piece => piece.image === sheet))
    assert.deepEqual(pieces.map(piece => piece.afterBlocks), [before, before, after, after])
    assert.ok(pieces[0].x < pieces[1].x)
    const [leftHand, rightHand] = pieces.slice(2)
    const front = blocks[after - 1]
    assert.ok(leftHand.handX < front.x && front.x < rightHand.handX)
    for (const hand of [leftHand, rightHand]) {
      assert.ok(Math.abs(hand.handX - front.x) < front.width / 2, 'hand overlaps the side of the front PR')
      assert.ok(hand.handY > front.y && hand.handY < front.y + front.height / 2, 'hand cradles the lower edge')
    }
  }
  assert.deepEqual(arms.slice(0, 4).map(({ x, y }) => [x, y]), [[167, 272], [244, 267], [170, 272], [247, 267]])
  const previewArms = [...arms]
  assert.ok(labels.includes(note))
  draws.length = blocks.length = labels.length = arms.length = 0
  const png = await photo.exportPng()
  assert.equal(png.type, 'image/png')
  assert.deepEqual(draws, expected)
  assert.deepEqual(blocks, previewBlocks)
  assert.deepEqual([output.width, output.height], [3600, 2080])
  assert.deepEqual(arms, previewArms)
  assert.ok(labels.includes(note))
  blocks.length = draws.length = arms.length = labels.length = 0
  photo.draw(contributors)
  assert.equal(blocks.length, 0)
  assert.deepEqual(draws, expected)
  assert.equal(arms.length, 0)
  assert.equal(labels.includes(note), false)
  assert.deepEqual(readTile.mock.calls.map(call => call.arguments), [[144, 269, 144, 30]])
})

test('each contributor carries the latest five PRs and owns every remaining block at their feet', async t => {
  const totals = [80, 6, 5, 2, 1, 0]
  const people = totals.map((count, index) => ({ login: 'person' + index, count }))
  const records = totals.map((count, index) => Array.from({ length: count }, (_, i) => ({ number: 1000 * (index + 1) - i })))
  const figures = new Map(), labels = new Map()
  let center
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    translate(x, y) { center = { x, y } },
    drawImage(image, sx, sy, sw, sh, x, y, w, h) {
      if (sw === 144 && sh === 168) figures.set(image.index, { x, y, w, h })
    },
    fillText(text) {
      if (!text.startsWith('#')) return
      const number = Number(text.slice(1))
      assert.ok(!labels.has(number), 'each PR gets one block')
      labels.set(number, center)
    }
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  const canvas = { getContext: () => ctx }
  const doc = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: {
    createElement: () => ({ ...canvas, toBlob: (callback, type) => callback(new Blob([], { type })) })
  } })
  t.after(() => doc ? Object.defineProperty(globalThis, 'document', doc) : delete globalThis.document)
  const atlas = { spriteFor: (_, index) => ({ sheet: { index }, tile: 0 }) }
  const stage = createPhotoStage(canvas, atlas, { tag: 'v1.0.0', compareUrl: 'https://example.com/compare' })
  stage.draw(people, -1, records)
  assert.equal(figures.size, people.length)
  assert.deepEqual([...labels.keys()].toSorted(), records.flat().map(pr => pr.number).toSorted())

  const edgeHits = []
  for (const [index, prs] of records.entries()) {
    const { x, y, w, h } = figures.get(index)
    for (const { number } of prs.slice(0, 5)) {
      const held = labels.get(number)
      assert.ok(held.x > 0 && held.x < 144 && held.y > 84 && held.y < 135, 'held against the torso')
    }
    const pile = floorPRBlocks(prs, spriteIndex(people[index].login))
    assert.deepEqual(pile.map(block => block.record.number).toSorted(), prs.slice(5).map(pr => pr.number).toSorted())
    assert.equal(new Set(pile.map(block => block.x + ',' + block.y)).size, pile.length)
    for (const { x: localX, y: localY, record } of pile) {
      assert.deepEqual(labels.get(record.number), { x: localX, y: localY })
      const hit = [(x + localX * w / 144) / canvas.width, (y + localY * h / 168) / canvas.height]
      assert.equal(stage.hit(...hit), index)
      if (localX < 20 || localX > 124) edgeHits.push(hit)
    }
  }
  const preview = new Map(labels)
  labels.clear()
  await stage.exportPng()
  assert.deepEqual(labels, preview)
  labels.clear()
  stage.draw(people)
  assert.ok(edgeHits.length)
  assert.ok(edgeHits.every(hit => stage.hit(...hit) === -1))
})

test('class photo keeps each contributor individually visible and selectable as the class grows', () => {
  const placements = [], prLabels = []
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    fillText(label) { if (label.startsWith('#')) prLabels.push(label) },
    drawImage(image, sx, sy, sw, sh, x, y, w, h) {
      if (sw === 144 && sh === 168) placements.push({ index: image.index, x, y, w, h })
    }
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  const canvas = { getContext: () => ctx }
  const atlas = { spriteFor: (login, index) => ({ sheet: { index }, tile: 0 }) }
  const stage = createPhotoStage(canvas, atlas, { tag: 'v1.0.0', compareUrl: 'https://example.com/compare' })
  for (const count of [8, 12, 14, 20, 180]) {
    placements.length = prLabels.length = 0
    const people = Array.from({ length: count }, (_, index) => ({ login: `octocat-${index}`, count: count - index }))
    stage.draw(people, -1, [[{ number: 14412 }, { number: 14413 }], [{ number: 200 }]])
    assert.equal(placements.length, count)
    assert.deepEqual(prLabels.toSorted(), ['#14412', '#14413', '#200'])
    assert.equal(stage.anchor(count), null)
    for (const [i, { index, x, y, w, h }] of placements.entries()) {
      assert.ok(x >= 0 && x + w <= canvas.width && y >= 190 && y + h <= canvas.height - 67, `${count} contributors`)
      assert.equal(stage.hit((x + w / 2) / canvas.width, (y + h / 2) / canvas.height), index)
      const anchor = stage.anchor(index)
      assert.ok(Math.abs(anchor.x * canvas.width - (x + w / 2)) < 0.01)
      assert.ok(anchor.y * canvas.height > y + h * 0.6 && anchor.y * canvas.height < y + h * 0.75)
      assert.equal(stage.hit(anchor.x, anchor.y), index)
      const outsideFigureX = (x + w * 0.16) / canvas.width
      assert.equal(stage.hit(outsideFigureX, anchor.y), -1)
      for (const other of placements.slice(i + 1)) {
        assert.ok(x + w <= other.x || x >= other.x + other.w || y + h <= other.y || y >= other.y + other.h, `${count} contributors`)
      }
    }
  }
})
