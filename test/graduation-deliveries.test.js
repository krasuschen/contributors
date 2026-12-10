import assert from 'node:assert/strict'
import test from 'node:test'
import { createDeliveryTimeline } from '../src/graduation-deliveries.js'

const contributors = [{ login: 'alice', githubId: '51' }, { login: 'bob', githubId: '52' }]
const pr = (number, mergedAt, author, authorId) => ({ number, mergedAt, author, authorId })
function collectThrows(timeline, seconds) {
  const throws = []
  timeline.advance(seconds, delivery => throws.push(delivery))
  return throws
}

test('plaza plays real merge instants in order and gives closely merged PRs a shorter interval', () => {
  const timeline = createDeliveryTimeline(contributors)
  const latest = pr(50, '2025-02-02T03:00:00Z', 'alice')
  const tied = pr(22, '2025-02-01T20:00:00-05:00', 'bob')
  const first = pr(18, '2025-02-02T01:00:00Z', 'ALICE')
  const records = [latest, tied, first, first]
  timeline.setRecords(records)
  let elapsed = 0
  const deliveries = []
  const tick = seconds => timeline.advance(seconds, ({ record }) => {
    deliveries.push({ record, at: elapsed })
  }, dt => { elapsed += dt })
  tick(1.1)
  assert.deepEqual(deliveries, [])
  tick(.11)
  assert.deepEqual(deliveries.map(d => d.record), [first])
  assert.equal(timeline.setRecords(records.map(record => ({ ...record }))), false)
  tick(8.5)
  assert.deepEqual(deliveries.map(d => d.record), [first, tied, latest])
  const [a, b, c] = deliveries.map(d => d.at)
  assert.ok(Math.abs(a - 1.2) < 1e-8)
  assert.ok(b - a < c - b)
  assert.deepEqual(records.map(r => r.number), [50, 22, 18, 18])
})

test('each walker’s nearest pending PR is the next one they toss, including after a replay', () => {
  const timeline = createDeliveryTimeline(contributors)
  const first = pr(42, '2025-02-02T12:00:00Z', 'old-alice', 51)
  const second = pr(12, '2025-02-02T13:00:00Z', 'bob')
  const third = pr(13, '2025-02-02T13:00:00Z', 'alice')
  const records = [third, second, first, first, pr(9, first.mergedAt, null)]
  assert.deepEqual(timeline.pendingFor(0), [])
  assert.deepEqual(timeline.pendingFor(-1), [])
  timeline.setRecords(records)
  assert.deepEqual(timeline.pendingFor(0), [first, third])
  const bobsQueue = timeline.pendingFor(1)
  assert.deepEqual(bobsQueue, [second])
  assert.deepEqual(collectThrows(timeline, 1.21).map(d => d.record), [first])
  const alicesQueue = timeline.pendingFor(0)
  assert.deepEqual(alicesQueue, [third])
  assert.equal(timeline.pendingFor(1), bobsQueue)

  const cloned = records.map(record => ({ ...record }))
  assert.equal(timeline.setRecords(cloned), false)
  assert.equal(timeline.pendingFor(0), alicesQueue)
  assert.equal(timeline.pendingFor(1), bobsQueue)
  const enriched = cloned.map(record => record.number === third.number
    ? { ...record, issues: [{ repository: 'langgenius/dify', number: 17 }] } : record)
  assert.equal(timeline.setRecords(enriched), false)
  assert.equal(timeline.pendingFor(0)[0], enriched[0])
  assert.equal(timeline.pendingFor(1), bobsQueue)
  const updated = cloned.map(record => record.number === third.number ? { ...record, title: 'Updated' } : record)
  assert.equal(timeline.setRecords(updated), false)
  const revisedQueue = timeline.pendingFor(0)
  assert.notEqual(revisedQueue, alicesQueue)
  assert.equal(revisedQueue[0], updated[0])
  assert.equal(alicesQueue[0], third)
  assert.equal(timeline.pendingFor(1), bobsQueue)
  const seen = []
  timeline.advance(8.5, ({ record }) => {
    seen.push(record)
    if (record.number === second.number) assert.equal(timeline.pendingFor(0), revisedQueue)
    assert.deepEqual(timeline.pendingFor(1), [])
  })
  assert.deepEqual(seen, [updated[1], updated[0]])
  assert.deepEqual(timeline.pendingFor(0), [])

  collectThrows(timeline, .30)
  assert.deepEqual(timeline.pendingFor(0).map(record => record.number), [42, 13])
  assert.deepEqual(timeline.pendingFor(1).map(record => record.number), [12])
  assert.deepEqual(collectThrows(timeline, 1.2).map(d => d.record.number), [42])
  assert.deepEqual(timeline.pendingFor(0).map(record => record.number), [13])
  timeline.setRecords([])
  assert.deepEqual(timeline.pendingFor(0), [])
  assert.deepEqual(timeline.pendingFor(1), [])
})

test('IDs identify renamed authors and login fallback never assigns a known conflicting or ambiguous walker', () => {
  const timeline = createDeliveryTimeline([...contributors, { login: 'vintage' },
    { login: 'shared', githubId: '53' }, { login: 'SHARED', githubId: '54' }])
  const date = '2025-02-02'
  timeline.setRecords([
    pr(1, date, 'bob', 51), pr(2, date, 'alice', 99), pr(3, date, 'bob'), pr(4, date, 'VINTAGE', 55),
    pr(5, date, 'shared'), pr(6, date, null), pr(7, date, 'outside'), pr(8, date, null, 54)
  ])
  const sequence = collectThrows(timeline, 11.3).map(({ record, index }) => [record.number, index])
  assert.deepEqual(sequence, [[1, 0], [3, 1], [4, 2], [8, 4], [1, 0]])
})

test('empty and replaced timelines clear previous events, and even decades between merges fit the lap', () => {
  const timeline = createDeliveryTimeline(contributors)
  assert.deepEqual(collectThrows(timeline, 60), [])
  assert.equal(timeline.celebration, 0)
  timeline.setRecords([pr(1, '2000-01-01', 'alice'), pr(2, '2040-01-01', 'bob')])
  assert.deepEqual(collectThrows(timeline, 9.8).map(d => d.record.number), [1, 2])
  assert.equal(timeline.setRecords([]), true)
  assert.equal(timeline.celebration, 0)
  assert.deepEqual(collectThrows(timeline, 10), [])
  assert.equal(timeline.setRecords([pr(90, 'unknown', 'alice'), pr(0, '2025-02-03', 'bob')]), false)
  assert.equal(timeline.setRecords([pr(3, '2025-01-01', 'alice')]), true)
  assert.deepEqual(collectThrows(timeline, 9.8).map(d => d.record.number), [3])
})

test('nearby gatherings use witnessed merges within one 30-minute window, without replaying the same group', () => {
  const timeline = createDeliveryTimeline([...contributors, { login: 'chen' }, { login: 'dani' }, { login: 'eli' }])
  const merge = (number, minute, login) => pr(number, new Date(Date.UTC(2025, 1, 1, 0, minute)).toISOString(), login)
  const records = [
    merge(10, 0, 'alice'), merge(8, 30, 'bob'), merge(22, 31, 'chen'), merge(17, 32, 'bob'),
    merge(13, 33, 'dani'), merge(26, 34, 'eli'), merge(27, 35, 'alice'), merge(5, 66, 'chen')
  ]
  timeline.setRecords([...records].reverse())
  const groups = collectThrows(timeline, 31.3).map(delivery => delivery.nearby)
  assert.deepEqual(groups, [
    null,
    { kind: 'nearby', indices: [0, 1], numbers: [10, 8] },
    { kind: 'nearby', indices: [1, 2], numbers: [8, 22] },
    null,
    { kind: 'nearby', indices: [2, 1, 3], numbers: [22, 17, 13] },
    { kind: 'nearby', indices: [2, 1, 3, 4], numbers: [22, 17, 13, 26] },
    { kind: 'nearby', indices: [1, 3, 4, 0], numbers: [17, 13, 26, 27] },
    null,
    null
  ])
})

test('review gatherings link only distinct in-roster people with actual reviews by merge time', () => {
  const timeline = createDeliveryTimeline([...contributors, { login: 'ci[bot]', githubId: '53' },
    { login: 'chen' }, { login: 'dani', githubId: '54' }, { login: 'eli', githubId: '55' }])
  const record = pr(10, '2025-02-03T12:00:00Z', 'alice', '51')
  timeline.setRecords([record])
  const [delivery] = collectThrows(timeline, 9.8)
  const row = (login, githubId, submittedAt = record.mergedAt) => ({ login, githubId, submittedAt })
  const skipped = [row('outsider', 88), row('bob', 89), row('bob', 52, '2025-02-03T12:00:01Z'),
    row('dani', 54, 'unknown'), row('old-bot-name', 53), row('ci[bot]', 52), row('old-alice-name', 51)]
  assert.equal(timeline.reviewGathering(delivery, skipped), null)
  const reviews = [...skipped, row('old-bob-name', 52), row('BOB'), row('CHEN'), row('dani', 54), row('eli', 55)]
  assert.deepEqual(timeline.reviewGathering(delivery, reviews), { kind: 'review', indices: [0, 1, 3, 4], numbers: [10] })
})

test('each 10, 30 or 60 second lap finishes with a cheer after the last delivery and fresh queues at touchdown', () => {
  for (const [count, budget] of [[1, 10], [5, 10], [6, 30], [30, 30], [31, 60], [163, 60], [1000, 60]]) {
    const timeline = createDeliveryTimeline(contributors)
    const records = Array.from({ length: count }, (_, i) =>
      pr(i + 1, '2025-02-02', contributors[i % contributors.length].login))
    // Include duplicate and ineligible raw records to exercise threshold selection.
    timeline.setRecords([...records].reverse().concat(records[0], pr(count + 1, '2025-02-02', 'outsider')))
    assert.equal(timeline.regrowth, 1)
    const expected = records.map(record => record.number)
    const launched = [], landed = [], inFlight = []
    let elapsed = 0, frame = 0, target = 0
    const tick = dt => timeline.advance(dt, ({ record }, travel) => {
      assert.ok(Number.isFinite(travel) && travel > 0)
      launched.push(record.number)
      const due = elapsed + travel
      if (inFlight.length) assert.ok(due > inFlight.at(-1).due, 'overlapping flights must land in launch order')
      inFlight.push({ number: record.number, due })
    }, step => {
      elapsed += step
      // The renderer receives the exact in-frame interval until the next event.
      while (inFlight.length && inFlight[0].due <= elapsed + 1e-8) landed.push(inFlight.shift())
    })
    function advanceTo(end) {
      const frames = [.039, .081, .9, .12, 1.83, .014]
      while (target < end) {
        const dt = Math.min(end - target, frames[frame++ % frames.length])
        tick(dt)
        target += dt
      }
      assert.ok(Math.abs(elapsed - end) < 1e-8)
    }
    advanceTo(budget - 1.01)
    assert.ok(landed.length < count, 'the last PR is still flying')
    assert.equal(timeline.celebration, 0)
    advanceTo(budget - .99)
    assert.deepEqual(launched, expected)
    assert.deepEqual(landed.map(flight => flight.number), expected)
    assert.ok(Math.abs(landed.at(-1).due - (budget - 1)) < 1e-8)
    const takeoff = timeline.celebration
    assert.ok(takeoff > 0 && takeoff < 1)
    tick(0)
    assert.equal(timeline.celebration, takeoff, 'pausing holds the jump in place')
    assert.equal(timeline.setRecords(records.map(record => ({ ...record, title: 'Revised' }))), false)
    assert.equal(timeline.celebration, takeoff)
    advanceTo(budget - .01)
    assert.ok(timeline.celebration > takeoff && timeline.celebration < 1)
    assert.deepEqual(timeline.pendingFor(0), [])
    assert.deepEqual(timeline.pendingFor(1), [])
    advanceTo(budget)
    assert.equal(timeline.celebration, 0)
    assert.equal(timeline.pendingFor(0).length + timeline.pendingFor(1).length, count)
    assert.equal(timeline.regrowth, 0)
    advanceTo(budget + .5)
    assert.equal(timeline.celebration, 0)
    assert.ok(timeline.regrowth > .1 && timeline.regrowth < 1)
    advanceTo(budget + 1.01)
    assert.equal(timeline.regrowth, 1)
    // One delayed frame may encompass every throw in a release.
    tick(budget - 1.02)
    assert.deepEqual(launched.slice(count), expected)
    assert.deepEqual(landed.slice(count).map(flight => flight.number), expected)
    assert.ok(Math.abs(landed.at(-1).due - (2 * budget - 1)) < 1e-8)
  }
})

test('the cottage counts receipts, keeps repairs across metadata updates and starts over after the cheer', () => {
  const timeline = createDeliveryTimeline(contributors)
  const records = [pr(4, '2025-02-02', 'alice'), pr(5, '2025-02-03', 'bob'), pr(6, '2025-02-04', 'outside')]
  assert.equal(timeline.repairProgress, 1)
  timeline.setRecords(records)
  collectThrows(timeline, 1.3)
  assert.equal(timeline.repairProgress, 0)
  timeline.receive()
  assert.equal(timeline.repairProgress, .5)
  timeline.setRecords(records.map(record => ({ ...record, issues: [] })))
  assert.equal(timeline.repairProgress, .5)
  collectThrows(timeline, 7.8)
  timeline.receive()
  assert.ok(timeline.celebration > 0)
  assert.equal(timeline.repairProgress, 1)
  collectThrows(timeline, 1)
  assert.equal(timeline.repairProgress, 0)
  timeline.setRecords([])
  assert.equal(timeline.repairProgress, 1)
})
