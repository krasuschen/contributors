import test from 'node:test'
import assert from 'node:assert/strict'
import { createGatheringMotion } from '../src/graduation-gathering-motion.js'
import { plazaPoint as project } from '../src/graduation-plaza.js'

const cottage = [0.505, 0.05, 0.865, 0.348]
const obstacles = [cottage, [0.07, 0.32, 0.18, 0.43]]
const walkable = (u, v) => u >= 0.035 && u <= 0.965 && v >= 0.035 && v <= 0.965 &&
  !obstacles.some(([a, b, c, d]) => u > a && u < c && v > b && v < d)
const walker = (u, v) => ({ u, v, phase: 0, speed: 23, wait: 1, remaining: 1, flip: false })
const position = p => project(p.u, p.v)

test('walkers on opposite sides take continuous clear paths, face each other, then rejoin free roam', () => {
  const people = [walker(0.66, 0.04), walker(0.89, 0.19), walker(0.12, 0.22), walker(0.37, 0.8), walker(0.4, 0.4)]
  const others = { ...people[4] }
  const motion = createGatheringMotion(people, { project, walkable, obstacles, size: 75 })
  const before = people.map(position)
  assert.equal(motion.start([1, 0, 3, 2]), true)
  assert.deepEqual(people.map(position), before)
  assert.equal(motion.has(4), false)
  motion.advance(0)
  assert.deepEqual(people.map(position), before)
  let together, heldFrames = 0
  for (let frame = 0; motion.active && frame < 200; frame++) {
    const last = people.map(position)
    motion.advance(0.04)
    for (const [i, person] of people.entries()) {
      const [x, y] = position(person)
      assert.ok(walkable(person.u, person.v))
      assert.ok(Math.hypot(x - last[i][0], y - last[i][1]) < 12, 'step is continuous')
    }
    if (motion.active && people.slice(0, 4).every(p => p.remaining === 0)) {
      together ??= people.map(position)
      assert.deepEqual(people.map(position), together)
      heldFrames++
    }
  }
  assert.equal(motion.active, false)
  assert.ok(heldFrames >= 45, 'figures stay together for an observable moment')
  const group = people.slice(0, 4).sort((a, b) => position(a)[0] - position(b)[0])
  assert.equal(group[0].flip, false)
  assert.equal(group.at(-1).flip, true)
  for (let i = 1; i < group.length; i++) {
    const gap = position(group[i])[0] - position(group[i - 1])[0]
    assert.ok(gap > 35 && gap < 90, 'each figure has a distinct place in the same group')
  }
  assert.ok(group.every(p => p.phase > 0 && p.wait === 0 && p.remaining === 0))
  assert.deepEqual(people[4], others)
})

test('invalid or unreachable groups leave walkers alone and cancellation keeps their current positions', () => {
  const people = [walker(0.13, 0.21), walker(0.92, 0.73), walker(0.51, 0.91)]
  const motion = createGatheringMotion(people, { project, walkable, obstacles, size: 43 })
  assert.equal(motion.start([0, 1]), true)
  motion.advance(0.2)
  for (const invalid of [[0], [0, 0], [1, 9], [0, 1, -1], [1, 2, 0, 1, 2]]) {
    assert.equal(motion.start(invalid), false)
  }
  assert.equal(motion.has(2), false)
  const before = people.map(position)
  motion.clear()
  motion.advance(1)
  assert.deepEqual(people.map(position), before)
  assert.equal(motion.active, false)
  const inaccessible = createGatheringMotion(people, { project, walkable: () => false, obstacles, size: 43 })
  assert.equal(inaccessible.start([0, 1]), false)
  assert.deepEqual(people.map(position), before)
})

test('the gathering bubble identifies the meeting only after everyone arrives', () => {
  for (const kind of ['nearby', 'review', 'issue']) {
    const people = [walker(0.19, 0.25), walker(0.81, 0.83)]
    const motion = createGatheringMotion(people, { project, walkable, obstacles, size: 55 })
    let bubble, caption, dots = 0, branches = 0
    const ctx = new Proxy({
      translate(x, y) { bubble = [x, y] },
      measureText: () => ({ width: 60 }), fillText(text) { caption = text },
      arc() { dots++ }, quadraticCurveTo() { branches++ }
    }, { get: (obj, key) => obj[key] ?? (() => {}) })
    motion.start([0, 1], kind, 13088)
    motion.advance(0.3)
    motion.paintBubble(ctx)
    assert.equal(bubble, undefined)
    for (let i = 0; i < 150 && people.some(p => p.remaining > 0); i++) motion.advance(0.04)
    motion.paintBubble(ctx)
    assert.ok(bubble[1] < Math.min(...people.map(p => position(p)[1] - 55)))
    assert.equal(dots, kind === 'issue' ? 2 : 3)
    assert.equal(caption, kind === 'issue' ? '#13088' : undefined)
    assert.equal(branches, kind === 'nearby' ? 1 : 0)
    motion.advance(3)
    motion.paintBubble(ctx)
    assert.equal(dots, kind === 'issue' ? 2 : 3)
  }
})
