import assert from 'node:assert/strict'
import test from 'node:test'
import { createPRTrail } from '../src/graduation-pr-trails.js'

const person = { x: 500, depth: 400, h: 50, flip: false }
const prs = [91, 10, 24, 37].map(number => ({ number }))

test('the nearest PR follows the walker around turns before the rest of the merge-ordered line', () => {
  const trail = createPRTrail(0)
  trail.update(person, prs)
  for (let dx = 5; dx <= 60; dx += 5) trail.update({ ...person, x: 500 + dx }, prs, .1)
  let items
  for (let dy = 5; dy <= 55; dy += 5) items = trail.update({ ...person, x: 560, depth: 400 + dy }, prs, .1)
  assert.deepEqual(items.map(item => item.record.number), [91, 10, 24, 37])
  const [a, b, c, d] = items
  assert.equal(a.x, 560)
  assert.equal(b.x, 560)
  assert.ok(a.depth > b.depth && b.depth > 400)
  assert.equal(c.depth, 400)
  assert.equal(d.depth, 400)
  assert.ok(d.x < c.x && c.x < 560)
})

test('one throw removes one record immediately, then its followers close the gap only in running time', () => {
  const trail = createPRTrail(1)
  const before = trail.update(person, prs).map(item => item.x)
  const next = prs.slice(1)
  const frozen = trail.update(person, next, 0)
  assert.deepEqual(frozen.map(item => item.x), before.slice(1))
  assert.deepEqual(frozen.map(item => item.record), next)
  assert.equal(trail.update(person, next, 0)[0].x, before[1])
  const advanced = trail.update(person, next, .05)[0].x
  assert.ok(advanced > before[1] && advanced < before[0])
  assert.ok(Math.abs(trail.update(person, next, .4)[0].x - before[0]) < 1)
  assert.deepEqual(trail.update(person, []), [])
  assert.deepEqual(trail.update(person, prs).map(item => item.x), before)
})

test('a replay grows the queue from the walker outward, one ordered prefix at a time', () => {
  const trail = createPRTrail(1)
  const full = trail.update(person, prs).map(({ x, w }) => ({ x, w }))
  trail.update(person, [])
  assert.deepEqual(trail.update(person, prs, 0, 0), [])

  const [head] = trail.update(person, prs, .1, .125)
  assert.equal(head.record, prs[0])
  assert.ok(head.x < person.x && head.x > full[0].x)
  assert.equal(head.w, full[0].w / 2)

  const prefix = trail.update(person, prs, .1, .375)
  assert.deepEqual(prefix.map(item => item.record), prs.slice(0, 2))
  assert.equal(prefix[0].x, full[0].x)
  assert.ok(prefix[1].x < full[0].x && prefix[1].x > full[1].x)
  const snapshot = items => items.map(({ x, w }) => ({ x, w }))
  const paused = snapshot(prefix)
  assert.deepEqual(snapshot(trail.update(person, prs, 0, .375)), paused)
  assert.deepEqual(snapshot(trail.update(person, prs, .1, 1)), full)
})

test('initial long queues stay on the bounded pavement and keep every record in order', () => {
  const project = (u, v) => [1000 * u, 1000 * v]
  const walkable = (u, v) => u >= .44 && u < .67 && v >= .3 && v < .65 &&
    !(u >= .45 && u < .48 && v >= .34 && v < .54)
  const trail = createPRTrail(0, { project, walkable })
  const many = Array.from({ length: 100 }, (_, i) => ({ number: 1000 - i }))
  const items = trail.update({ ...person, u: .5, v: .4 }, many)
  assert.deepEqual(items.map(item => item.record), many)
  for (const item of items) {
    assert.ok(walkable(item.x / 1000, item.depth / 1000))
    assert.ok(Math.hypot(item.x - person.x, item.depth - person.depth) <= 240)
    assert.ok(item.y < item.depth && item.w > 0 && item.h > 0)
  }
  assert.equal(new Set(items.map(p => p.x + ',' + p.depth)).size, many.length)
})

test('trail cubes taper toward the tail and grow smoothly as they approach the walker', () => {
  const trail = createPRTrail(0)
  const records = Array.from({ length: 80 }, (_, i) => ({ number: i + 1 }))
  const sizes = trail.update(person, records).map(item => item.w)
  assert.ok(sizes.every((w, i) => w > 0 && (!i || sizes[i - 1] > w)))
  assert.ok(sizes.at(-1) < sizes[0] / 5)
  const next = records.slice(1)
  const frozen = trail.update(person, next, 0)
  assert.deepEqual(frozen.map(item => item.w), sizes.slice(1))
  const head = trail.update(person, next, .05)[0]
  assert.ok(head.w > sizes[1] && head.w < sizes[0])
  assert.ok(Math.abs(trail.update(person, next, 1)[0].w - sizes[0]) < .01)
})
