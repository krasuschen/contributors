import assert from 'node:assert/strict'
import test from 'node:test'
import { createGraduationPlaza } from '../src/graduation-plaza.js'
import { createPhotoStage, spriteIndex } from '../src/graduation-stage.js'
import { containsFloorBlock, floorPRBlocks } from '../src/graduation-photo-piles.js'
import { drawPRBlock } from '../src/graduation-photo-blocks.js'
import { tossPullRequest } from '../src/graduation-delivery-art.js'

test('wandering plaza shows paused queues, removes the thrown head before landing and gathers its participants', async t => {
  let seed = 48
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  })
  const sheet = { width: 1152, height: 1008 }
  const claimedSheet = { width: 1152, height: 168 }
  const atlas = { spriteFor: login => login === 'person179' ? { sheet: claimedSheet, tile: 2 } : { sheet, tile: 0 } }
  let count = 0, positions = [], origin, label, claimedCenter, maskSource, flightOrigin
  let groundY, cottageImage, elevations = []
  const paintedQueue = new Map()
  const airborne = new Set()
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: text.length * 10 }),
    ellipse(x, y) { groundY = y },
    translate: (x, y) => { origin = [x, y] },
    drawImage(image, ...args) {
      if (args.length === 2 && image.width === 399) cottageImage = image
      if (args.length === 2 && image.width === 1200) {
        count = 0
        positions = []
        elevations = []
        paintedQueue.clear()
        airborne.clear()
      }
      if (image.prLabel && args.length === 4) {
        const [x, y, w, h] = args
        paintedQueue.set(image.prLabel, [x + w / 2, y + h / 2])
      }
      if (args.length === 2) maskSource = image
      if (args.length === 8 && (image === sheet || image === claimedSheet)) {
        count++
        positions.push(origin)
        // A sprite's shadow (or selection ring) is on the ground, including while it jumps.
        elevations.push((groundY - origin[1]) / args[7])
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
    getContext() {
      if (this.brush) return this.brush
      this.brush = Object.create(ctx)
      this.brush.fillText = (text, x, y) => {
        if (text.startsWith('#')) {
          if (this === canvas) {
            flightOrigin = origin
            airborne.add(text)
          } else this.prLabel = text
        }
        ctx.fillText(text, x, y)
      }
      return this.brush
    }
    getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 700 } }
  }
  const doc = new EventTarget()
  doc.createElement = () => new Canvas()
  const frames = new Map()
  let time = 1
  let frameId = 0, visibility, disconnected = false
  const globals = {
    document: doc,
    performance: { now: () => time },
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
  const delivered = [], groups = [], queues = [], listeners = new Set()
  const records = [2, 1].map(number => ({ number, author: 'person0', mergedAt: '2025-02-02T09:00:00Z' }))
  let state = { status: 'ready', records }
  const scene = createGraduationPlaza(canvas, atlas, { contributors }, {
    onMember: i => { selected = i },
    onDelivery: record => delivered.push(record?.number ?? null),
    onQueueChange: (index, queue) => queues.push([index, queue?.map(pr => pr.number)]),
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
  assert.equal(listeners.size, 1)
  scene.select(0)
  assert.deepEqual(queues.at(-1), [0, [1, 2]])
  assert.deepEqual([...paintedQueue.keys()].sort(), ['#1', '#2'])
  assert.deepEqual(delivered, [])
  canvas.dispatchEvent(Object.assign(new Event('click'), claimedCenter))
  assert.equal(selected, 179)
  selected = null
  scene.select(179)
  assert.equal(label.text, '@person179')
  const click = Object.assign(new Event('click'), { clientX: label.x, clientY: label.y })
  canvas.dispatchEvent(click)
  assert.equal(selected, 179)

  assert.deepEqual(queues.at(-1), [179, []])
  scene.select(0)
  queues.length = 0
  state = { status: 'pending', records: records.slice(0, 1) }
  for (const listen of listeners) listen(state)
  assert.deepEqual(queues.at(-1), [0, undefined])

  scene.setPaused(false)
  assert.equal(listeners.size, 1)
  const before = positions
  function tick(milliseconds = 40) {
    const [id, callback] = frames.entries().next().value
    frames.delete(id)
    time += milliseconds
    callback(time)
  }
  for (let i = 0; i < 125; i++) tick()
  assert.equal(count, 180)
  assert.notDeepEqual(positions, before)
  assert.deepEqual(delivered, []) // A pending page may omit older merges.
  state = { status: 'ready', records }
  for (const listen of listeners) listen(state)
  assert.deepEqual(queues.at(-1), [0, [1, 2]])
  const damagedCottage = cottageImage
  assert.ok(damagedCottage)
  let head
  for (let i = 0; i < 180 && queues.at(-1)[1].length === 2; i++) {
    head = paintedQueue.get('#1')
    tick()
  }
  assert.deepEqual(queues.at(-1), [0, [2]])
  assert.deepEqual([...paintedQueue.keys()], ['#2'])
  assert.ok(Math.hypot(head[0] - flightOrigin[0], head[1] - flightOrigin[1]) < 1)
  assert.deepEqual(delivered, []) // The head has left the trail but is still in flight.
  assert.equal(cottageImage, damagedCottage, 'launching a PR does not repair the house')
  scene.setPaused(true)
  assert.equal(frames.size, 0)
  assert.equal(listeners.size, 1)
  state = { status: 'ready', records: records.map(pr => ({ ...pr })) }
  for (const listen of listeners) listen(state)
  assert.deepEqual(queues.at(-1), [0, [2]])
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(listeners.size, 0)
  doc.hidden = false
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(listeners.size, 1)
  assert.equal(frames.size, 0)
  scene.setPaused(false, false)
  assert.equal(listeners.size, 0)
  assert.equal(frames.size, 0)
  scene.setPaused(false, true)
  assert.equal(listeners.size, 1)
  for (let i = 0; i < 180 && !delivered.length; i++) tick()
  assert.deepEqual(delivered, [1])
  const partlyRepaired = cottageImage
  assert.notEqual(partlyRepaired, damagedCottage)
  visibility([{ isIntersecting: false }])
  assert.equal(frames.size, 0)
  assert.equal(listeners.size, 0)
  visibility([{ isIntersecting: true }])
  assert.equal(frames.size, 1)
  assert.equal(listeners.size, 1)
  for (let i = 0; i < 250 && delivered.length === 1; i++) tick()
  assert.deepEqual(delivered, [1, 2])
  assert.notEqual(cottageImage, partlyRepaired)
  assert.notEqual(cottageImage, damagedCottage)
  assert.deepEqual(queues.at(-1), [0, []])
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
  assert.ok(queues.every(([index]) => index === 0))

  await t.test('authors of merges days apart meet when their delivered PRs acquire the same issue', () => {
    const merges = [
      { number: 400, author: 'person0', mergedAt: '2025-02-01T00:00:00Z' },
      { number: 401, author: 'person3', mergedAt: '2025-02-05T00:00:00Z' }
    ]
    for (const listen of listeners) listen({ status: 'ready', records: merges })
    for (let i = 0; i < 300 && delivered.at(-1) !== 401; i++) tick()
    assert.deepEqual(delivered.slice(-2), [400, 401])
    assert.ok(!groups.some(group => group?.kind === 'issue'))
    const issue = { repository: 'langgenius/dify', number: 13088 }
    const linked = merges.map(pr => ({ ...pr, issues: [issue] }))
    for (const listen of listeners) listen({ status: 'ready', records: linked })
    for (let i = 0; i < 60 && groups.at(-1)?.kind !== 'issue'; i++) tick()
    assert.deepEqual(groups.at(-1), { kind: 'issue', indices: [0, 3], numbers: [400, 401], issue })
    for (const listen of listeners) listen({ status: 'loading', records: [] })
  })

  await t.test('a dense release lands within a minute, regrows its trails and repeats in order at low frame rates', () => {
    const merges = Array.from({ length: 180 }, (_, i) => ({
      number: 1000 - i,
      author: i % 7 === 0 ? 'person1' : 'person0',
      mergedAt: new Date(Date.UTC(2025, 1, 4, 0, i)).toISOString()
    }))
    const expected = merges.map(pr => pr.number)
    const authors = ['person0', 'person1'].map(login => merges.filter(pr => pr.author === login))
    state = { status: 'ready', records: [...merges].reverse() }
    for (const listen of listeners) listen(state)
    const before = delivered.length
    let pending = queues.at(-1)[1].length, overlap = false, regrew = false
    for (let i = 1; i <= 300; i++) {
      tick(400)
      const landed = delivered.length - before
      const nextPending = queues.at(-1)[1].length
      overlap ||= airborne.size > 1
      if (nextPending > pending) {
        assert.ok(landed > 0 && landed % merges.length === 0, 'queues refill only after the last receipt')
      }
      pending = nextPending
      if (landed === merges.length && pending === authors[0].length && paintedQueue.size > 0 && paintedQueue.size < merges.length) {
        // On replay each author's visible cubes emerge from head to tail.
        for (const records of authors) {
          const visible = records.filter(pr => paintedQueue.has('#' + pr.number))
          assert.deepEqual(visible, records.slice(0, visible.length))
        }
        regrew = true
      }
      if (i === 75) {
        const arrivals = delivered.length
        const selectedQueue = queues.at(-1)
        doc.hidden = true
        doc.dispatchEvent(new Event('visibilitychange'))
        assert.equal(frames.size, 0)
        time += 90000
        doc.hidden = false
        doc.dispatchEvent(new Event('visibilitychange'))
        tick(0)
        assert.equal(delivered.length, arrivals)
        assert.equal(queues.at(-1), selectedQueue)
      }
      if (i % 150 === 0) {
        assert.deepEqual(delivered.slice(before + (i / 150 - 1) * merges.length), expected)
      }
    }
    assert.ok(overlap, 'several numbered cubes are in flight together')
    assert.ok(regrew, 'the completed first round is followed by visible partial trails')

    scene.setPaused(true)
    for (const listen of listeners) {
      listen({ status: 'loading', records: [] })
      listen(state)
    }
    const receiptsBeforeResume = delivered.length
    scene.setPaused(false)
    tick(2500)
    assert.deepEqual(delivered.slice(receiptsBeforeResume), [expected[0]], 'a delayed first frame counts from resume')
  })

  await t.test('every figure cheers after the last receipt and lands before the PR tails grow back', () => {
    state = { status: 'ready', records: [
      ...records, { ...records[0], number: 3, author: 'person1' }
    ] }
    for (const listen of listeners) listen(state)
    const before = delivered.length
    const grounded = () => elevations.every(height => Math.abs(height) < .05)
    tick(8850)
    assert.deepEqual(delivered.slice(before), [1, 2])
    assert.ok(airborne.has('#3'))
    assert.equal(paintedQueue.size, 0)
    assert.ok(grounded(), 'walkers stay grounded while the final PR is in flight')

    tick(650)
    assert.deepEqual(delivered.slice(before), [1, 2, 3])
    assert.equal(elevations.length, contributors.length)
    assert.ok(elevations.every(height => height > .18), 'even all 178 contributors without PRs are airborne')
    assert.deepEqual(queues.at(-1), [0, []])
    assert.equal(paintedQueue.size, 0)
    const peak = elevations
    scene.setPaused(true)
    time += 8000
    scene.select(0)
    assert.equal(frames.size, 0)
    assert.deepEqual(elevations, peak, 'a paused repaint holds the jump pose')
    scene.setPaused(false)
    tick(300)
    assert.ok(Math.max(...elevations) < Math.min(...peak), 'the whole crowd descends')
    assert.equal(paintedQueue.size, 0)

    tick(250)
    assert.ok(grounded())
    assert.deepEqual(queues.at(-1), [0, [1, 2]])
    assert.deepEqual([...paintedQueue.keys()].sort(), ['#1', '#3'], 'both authors regrow tails head first')
    tick(1000)
    assert.deepEqual([...paintedQueue.keys()].sort(), ['#1', '#2', '#3'])
  })
  scene.dispose()
  assert.equal(frames.size, 0)
  assert.equal(listeners.size, 0)
  assert.equal(disconnected, true)
  selected = null
  canvas.dispatchEvent(click)
  assert.equal(selected, null)
})

test('the numbered queue head follows the moving hand, crests above the street and lands in the slot once', () => {
  let cube, number, arrival
  const ctx = new Proxy({
    translate(x, y) { cube = [x, y] },
    fillText(label) { number = label },
    ellipse(x, y) { arrival = [x, y] }
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  const author = { x: 275, feet: 365, h: 100, flip: true }
  const target = [850, 365]
  const head = { x: 308, y: 354, w: 22, h: 17, blue: false }
  const flight = tossPullRequest(ctx, { number: 14412 }, author, target, head)
  flight.paint()
  assert.deepEqual(cube, [head.x, head.y])
  assert.equal(number, '#14412')
  author.x += 10
  assert.equal(flight.advance(0.30), false)
  flight.paint()
  assert.deepEqual(cube, [262, 325]) // The author's hand moved during pickup.
  assert.equal(flight.advance(0.75), false)
  flight.paint()
  assert.ok(cube[0] > 262 && cube[0] < target[0])
  assert.ok(cube[1] < 325)
  assert.equal(flight.advance(1), true)
  flight.paint()
  assert.deepEqual(arrival, target)
  assert.equal(flight.finished, false)
  assert.equal(flight.advance(0.5), false)
  assert.equal(flight.finished, true)
})

test('an airborne PR gains its issue tag when enrichment arrives without relaunching it', () => {
  const labels = []
  const ctx = new Proxy({
    canvas: { width: 1200 }, measureText: text => ({ width: 9 * text.length }),
    fillText: text => labels.push(text)
  }, { get: (obj, key) => obj[key] ?? (() => {}) })
  const person = { x: 100, feet: 350, h: 70 }
  const flight = tossPullRequest(ctx, { number: 13335 }, person, [850, 315], null, 1.2, 'langgenius/dify')
  flight.advance(.6)
  flight.paint()
  assert.deepEqual(labels.splice(0), ['#13335'])
  flight.paint([{ repository: 'langgenius/dify', number: 13279 }, { repository: 'octo/other', number: 2 }])
  assert.deepEqual(labels.splice(0), ['#13335', 'Issue #13279 +1'])
  flight.paint([{ repository: 'octo/other', number: 2 }])
  assert.deepEqual(labels.splice(0), ['#13335', 'Issue octo/other#2'])
})

// Record filled polygons to check the visible faces, including their actual hit areas.
function tracePolygons(onFace) {
  let vertices = []
  return {
    beginPath() { vertices = [] },
    moveTo(x, y) { vertices.push([x, y]) },
    lineTo(x, y) { vertices.push([x, y]) },
    fill() {
      if (vertices.length >= 3) onFace({ vertices, color: this.fillStyle })
    }
  }
}

test('blue and white PR cubes have three distinct visible faces with matching rotated floor hits', () => {
  const cube = { x: 69, y: 145, w: 38, h: 30, tilt: .22 }
  function hits(x, y) {
    const cos = Math.cos(cube.tilt), sin = Math.sin(cube.tilt)
    return containsFloorBlock([cube], cube.x + x * cos - y * sin, cube.y + x * sin + y * cos)
  }
  for (const blue of [true, false]) {
    const faces = [], stamps = []
    const ctx = new Proxy({
      ...tracePolygons(face => faces.push(face)),
      fillText(text) { stamps.push({ text, ink: this.fillStyle }) }
    }, { get: (obj, key) => obj[key] ?? (() => {}) })
    drawPRBlock(ctx, 14478, 0, 0, cube.w, cube.h, 0, blue)
    const centers = faces.map(({ vertices, color }) => ({
      x: vertices.reduce((sum, [x]) => sum + x, 0) / vertices.length,
      y: vertices.reduce((sum, [, y]) => sum + y, 0) / vertices.length,
      color
    }))
    const face = centers.find(face => face.color === (blue ? '#0033ff' : '#fff'))
    assert.ok(face)
    const top = centers.find(f => f.y < face.y - cube.h * .25)
    const side = centers.find(f => f.x > face.x + cube.w * .25)
    assert.ok(top && side)
    assert.equal(new Set([face.color, top.color, side.color]).size, 3)
    assert.deepEqual(stamps.map(stamp => stamp.text), ['#14478'])
    assert.notEqual(stamps[0].ink, face.color)
    for (const surface of [face, top, side]) assert.ok(hits(surface.x, surface.y))
    for (const { vertices } of faces) {
      assert.ok(vertices.every(([x, y]) => Math.abs(x) <= cube.w / 2 + .001 && Math.abs(y) <= cube.h / 2 + .001))
    }
    // Empty upper-left and lower-right corners still fall inside the bounding rectangle.
    assert.equal(hits(-cube.w * .48, -cube.h * .48), false)
    assert.equal(hits(cube.w * .48, cube.h * .48), false)
  }
})

test('the photo and PNG keep blue and white PR cubes between the claimed figure’s arms', async t => {
  const draws = [], arms = [], blocks = [], labels = []
  let paint = { faces: [] }
  const saved = []
  const ctx = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    save() { saved.push({ ...paint }) },
    restore() { paint = saved.pop() },
    drawImage(image, x, y, w, h) {
      if (w === 144 && h === 168) draws.push([image, x, y, w, h])
      else arms.push({ image, x, y, w, h, handX: paint.x, handY: paint.y, afterBlocks: blocks.length })
    },
    translate(x, y) { paint = { x, y, faces: [] } },
    ...tracePolygons(face => paint.faces.push(face)),
    fillText(label, labelX, labelY, labelWidth) {
      labels.push(label)
      if (label.startsWith('#')) {
        blocks.push({ ...paint, figure: draws.length - 1, label, labelX, labelWidth, ink: this.fillStyle })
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
  const labelSeparation = Math.abs(previous.x + previous.labelX - latest.x - latest.labelX)
  assert.ok(labelSeparation >= (previous.labelWidth + latest.labelWidth) / 2, 'the two recent numbers face out side by side')
  assert.deepEqual(blocks.map(block => block.label), ['#14527', '#14412', '#100'])
  for (const [i, { faces, ink }] of blocks.entries()) {
    const frontColor = i === 0 ? '#fff' : '#0033ff'
    assert.ok(faces.some(face => face.color === frontColor))
    assert.notEqual(ink, frontColor)
  }
  const previewBlocks = [...blocks]
  assert.equal(arms.length, 8)
  for (const [index, sheet, before, after] of [[0, custom, 0, 2], [4, 'default', 2, 3]]) {
    const pieces = arms.slice(index, index + 4)
    assert.ok(pieces.every(piece => piece.image === sheet))
    assert.deepEqual(pieces.map(piece => piece.afterBlocks), [before, before, after, after])
    assert.ok(pieces[0].x < pieces[1].x)
    const [leftHand, rightHand] = pieces.slice(2)
    const supported = blocks.slice(before, after).sort((a, b) => a.x - b.x)
    assert.ok(leftHand.handX < rightHand.handX)
    // One cube rests on both hands. With two, each palm supports its own cube.
    for (const [hand, cube] of [[leftHand, supported[0]], [rightHand, supported.at(-1)]]) {
      const corners = cube.faces.flatMap(face => face.vertices)
      const left = Math.min(...corners.map(([x]) => x)), right = Math.max(...corners.map(([x]) => x))
      const top = Math.min(...corners.map(([, y]) => y)), bottom = Math.max(...corners.map(([, y]) => y))
      assert.ok(right - left < 2 * (bottom - top), 'the held cube has depth')
      assert.ok(hand.handX > cube.x + left && hand.handX < cube.x + right, 'hand is under its cube')
      const palmRadius = Math.min(hand.w, hand.h) / 2
      assert.ok(hand.handY > cube.y && hand.handY - palmRadius < cube.y + bottom, 'palm reaches the lower edge')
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
    assert.ok(pile.every(block => block.w > 0 && block.h > 0 && block.w < 2 * block.h))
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
