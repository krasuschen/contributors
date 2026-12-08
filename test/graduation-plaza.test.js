import assert from 'node:assert/strict'
import test from 'node:test'
import { createGraduationPlaza } from '../src/graduation-plaza.js'
import { arrangePhotoBlocks } from '../src/graduation-block-layout.js'
import { createPhotoStage } from '../src/graduation-stage.js'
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

function recordingPhotoCanvas() {
  const labels = [], images = []
  let origin = [0, 0]
  const stamps = [], fills = [], outlines = []
  const origins = []
  const ctx = new Proxy({
    globalAlpha: 1,
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: text.length * 8 }),
    drawImage(...args) { images.push(args) },
    save() { origins.push(origin) },
    restore() { origin = origins.pop() },
    translate(x, y) { origin = [origin[0] + x, origin[1] + y] },
    fillRect(x, y, w, h) { fills.push({ x: origin[0] + x, y: origin[1] + y, w, h, color: this.fillStyle }) },
    strokeRect(x, y, w, h) {
      outlines.push({ x: origin[0] + x, y: origin[1] + y, w, h, color: this.strokeStyle, weight: this.lineWidth })
    },
    fillText(text, x, y) {
      labels.push(text)
      if (/^[@#]/.test(text)) stamps.push({ text, x: origin[0] + x, y: origin[1] + y })
    }
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  return { labels, images, stamps, fills, outlines, getContext: () => ctx }
}

function inscriptions(labels) {
  const handles = labels.filter(label => label.startsWith('@'))
  const numbers = labels.flatMap(label => label.match(/#\d+/g) ?? [])
  return { handles, numbers }
}

function blockFills(canvas, blocks) {
  return blocks.map(({ x, y, w, h }) => {
    const fills = canvas.fills.filter(rect => rect.x === x && rect.y === y && rect.w === w && rect.h === h)
    assert.equal(fills.length, 1, 'one flat rectangle fills the contributor block')
    return fills[0].color
  })
}

function blockOutlines(canvas, { x, y, w, h }) {
  return canvas.outlines.filter(rect => rect.x >= x && rect.y >= y && rect.x + rect.w <= x + w &&
    rect.y + rect.h <= y + h && rect.w > w * .8 && rect.h > h * .8)
}

test('the photo and its PNG show a signed block per contributor and up to two recent PRs', async t => {
  const canvas = recordingPhotoCanvas(), pngCanvas = recordingPhotoCanvas()
  pngCanvas.toBlob = (callback, type) => callback(new Blob([], { type }))
  const previousDoc = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => pngCanvas } })
  t.after(() => previousDoc ? Object.defineProperty(globalThis, 'document', previousDoc) : delete globalThis.document)
  const snapshot = { tag: 'v1.0.0', repository: 'example/project', base: 'v0.9.0', compareUrl: 'https://example.com/compare' }
  const logo = { naturalWidth: 200, naturalHeight: 89 }
  const contributors = [{ login: 'claimed', count: 3 }, { login: 'other', count: 2 }, { login: 'zero', count: 1 }]
  const photo = createPhotoStage(canvas, snapshot, logo)
  // The feed is ordered by merge time. A newer merge can have a lower PR number.
  const records = [[14412, 14527, 14533, 14371], [100], []].map(list => list.map(number => ({ number })))
  const note = 'More PRs are being verified.'
  photo.draw(contributors, -1, records, note)

  const imprint = inscriptions(canvas.labels)
  assert.deepEqual(imprint.handles.toSorted(), ['@claimed', '@other', '@zero'])
  assert.deepEqual(imprint.numbers.toSorted(), ['#100', '#14412', '#14527'])
  const onBlock = contributors.map(() => [])
  for (const { text, x, y } of canvas.stamps) {
    const index = photo.hit(x / canvas.width, y / canvas.height)
    assert.ok(index >= 0, text)
    onBlock[index].push(text)
  }
  assert.deepEqual(onBlock, [['@claimed', '#14412', '#14527'], ['@other', '#100'], ['@zero']])
  assert.deepEqual(canvas.images.map(([image]) => image), [logo])
  assert.ok(canvas.labels.includes(note))

  const blocks = arrangePhotoBlocks(contributors)
  const fills = blockFills(canvas, blocks)
  assert.deepEqual(new Set(fills), new Set(['#0033ff', '#fff']))
  const selected = blocks[0]
  const normalOutline = blockOutlines(canvas, selected)
  canvas.outlines.length = 0
  photo.draw(contributors, selected.index, records, note)
  const activeOutline = blockOutlines(canvas, selected)
  assert.ok(activeOutline.some(line => line.color !== fills[0] && line.weight > 0))
  assert.notDeepEqual(activeOutline, normalOutline)

  const png = await photo.exportPng()
  assert.deepEqual(blockFills(pngCanvas, blocks), fills)
  assert.deepEqual(blockOutlines(pngCanvas, selected), normalOutline)
  assert.equal(png.type, 'image/png')
  assert.deepEqual([pngCanvas.width, pngCanvas.height], [3600, 2080])
  assert.deepEqual(inscriptions(pngCanvas.labels), imprint)
  assert.deepEqual(pngCanvas.images.map(([image]) => image), [logo])
  assert.ok(pngCanvas.labels.includes(note))
  assert.ok(pngCanvas.labels.includes('example.com/compare'))

  canvas.labels.length = 0
  photo.draw(contributors)
  assert.deepEqual(inscriptions(canvas.labels), { handles: imprint.handles, numbers: [] })
  assert.ok(!canvas.labels.includes(note))
})

test('the ranked block layout keeps every member selectable, including small and crowded releases', () => {
  const canvas = recordingPhotoCanvas()
  const stage = createPhotoStage(canvas, { tag: 'v1.0.0' })
  for (const count of [0, 1, 4, 8, 14, 71, 180]) {
    const people = Array.from({ length: count }, (_, index) => ({ login: `dev${index}`, count: count - index }))
    canvas.labels.length = canvas.stamps.length = 0
    stage.draw(people)
    const blocks = arrangePhotoBlocks(people)
    assert.equal(blocks.length, count)
    assert.deepEqual(inscriptions(canvas.labels).handles.toSorted(), people.map(person => '@' + person.login).toSorted())
    assert.equal(stage.anchor(count), null)
    assert.equal(stage.hit(0, 0), -1)
    for (const [i, { index, member, x, y, w, h }] of blocks.entries()) {
      assert.equal(member, people[index])
      assert.ok(w > h && h > 0)
      assert.ok(x >= 0 && x + w <= canvas.width && y >= 190 && y + h <= canvas.height - 67)
      const anchor = stage.anchor(index)
      assert.equal(stage.hit(anchor.x, anchor.y), index)
      // Both ends of the broad block face are clickable.
      for (const fraction of [.15, .5, .85]) {
        assert.equal(stage.hit((x + w * fraction) / canvas.width, (y + h / 2) / canvas.height), index)
      }
      for (const other of blocks.slice(i + 1)) {
        assert.ok(x + w <= other.x || x >= other.x + other.w || y + h <= other.y || y >= other.y + other.h)
      }
    }
    if (count > 1) {
      const frontY = Math.max(...blocks.map(block => block.y))
      const front = blocks.filter(block => block.y === frontY).sort((a, b) => a.x - b.x)
      const distance = block => Math.abs(block.x + block.w / 2 - canvas.width / 2)
      assert.ok(distance(front.find(block => block.index === 0)) <= Math.min(...front.map(distance)) + .001)
      if (front.length > 1) {
        const [left, right] = front
        const gap = (left.x + left.w + right.x) / 2
        assert.equal(stage.hit(gap / canvas.width, (left.y + left.h / 2) / canvas.height), -1)
      }
    }
  }
})
