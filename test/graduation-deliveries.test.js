import assert from 'node:assert/strict'
import test from 'node:test'
import { createDeliveryTimeline } from '../src/graduation-deliveries.js'

const contributors = [{ login: 'alice', githubId: '51' }, { login: 'bob', githubId: '52' }]
const pr = (number, mergedAt, author, authorId) => ({ number, mergedAt, author, authorId })
const walking = () => true

test('plaza deliveries wait for each real walker, respect merge instants and break ties by PR number', () => {
  const timeline = createDeliveryTimeline(contributors)
  const latest = pr(50, '2025-02-02T03:00:00Z', 'alice')
  const tied = pr(22, '2025-02-01T20:00:00-05:00', 'bob')
  const first = pr(18, '2025-02-02T01:00:00Z', 'ALICE')
  const records = [latest, tied, first, first]
  timeline.setRecords(records)
  assert.equal(timeline.advance(0.1, walking), null)
  assert.equal(timeline.advance(1, index => index === 1), null)
  assert.equal(timeline.advance(1, walking).record, first)
  // A re-subscription to the same completed feed keeps the playhead and delay.
  assert.equal(timeline.setRecords(records.map(record => ({ ...record }))), false)
  assert.equal(timeline.advance(0.1, walking), null)
  assert.equal(timeline.advance(0.5, walking).index, 1)
  assert.equal(timeline.advance(0.6, walking), null)
  assert.equal(timeline.advance(4, walking).record.number, latest.number)
  assert.equal(timeline.advance(1, walking), null)
  assert.equal(timeline.advance(4, walking).record.number, first.number)
  assert.deepEqual(records.map(r => r.number), [50, 22, 18, 18])
})

test('IDs identify renamed authors and login fallback never assigns a known conflicting or ambiguous walker', () => {
  const timeline = createDeliveryTimeline([...contributors, { login: 'vintage' },
    { login: 'shared', githubId: '53' }, { login: 'SHARED', githubId: '54' }])
  const date = '2025-02-02'
  timeline.setRecords([
    pr(1, date, 'bob', 51), pr(2, date, 'alice', 99), pr(3, date, 'bob'), pr(4, date, 'VINTAGE', 55),
    pr(5, date, 'shared'), pr(6, date, null), pr(7, date, 'outside'), pr(8, date, null, 54)
  ])
  const sequence = Array.from({ length: 5 }, () => {
    const { record, index } = timeline.advance(10, walking)
    return [record.number, index]
  })
  assert.deepEqual(sequence, [[1, 0], [3, 1], [4, 2], [8, 4], [1, 0]])
})

test('empty and replaced timelines clear previous events, and even very long merge gaps are bounded', () => {
  const timeline = createDeliveryTimeline(contributors)
  assert.equal(timeline.advance(10, walking), null)
  timeline.setRecords([pr(1, '2000-01-01', 'alice'), pr(2, '2040-01-01', 'bob')])
  assert.equal(timeline.advance(10, walking).record.number, 1)
  assert.equal(timeline.advance(1, walking), null)
  assert.equal(timeline.advance(3, walking).record.number, 2)
  assert.equal(timeline.setRecords([]), true)
  assert.equal(timeline.advance(10, walking), null)
  assert.equal(timeline.setRecords([pr(90, 'unknown', 'alice'), pr(0, '2025-02-03', 'bob')]), false)
  assert.equal(timeline.setRecords([pr(3, '2025-01-01', 'alice')]), true)
  assert.equal(timeline.advance(0.1, walking), null)
  assert.equal(timeline.advance(1, walking).record.number, 3)
})

test('nearby gatherings use witnessed merges within one 30-minute window, without replaying the same group', () => {
  const timeline = createDeliveryTimeline([...contributors, { login: 'chen' }, { login: 'dani' }, { login: 'eli' }])
  const merge = (number, minute, login) => pr(number, new Date(Date.UTC(2025, 1, 1, 0, minute)).toISOString(), login)
  const records = [
    merge(10, 0, 'alice'), merge(8, 30, 'bob'), merge(22, 31, 'chen'), merge(17, 32, 'bob'),
    merge(13, 33, 'dani'), merge(26, 34, 'eli'), merge(27, 35, 'alice'), merge(5, 66, 'chen')
  ]
  timeline.setRecords([...records].reverse())
  const next = () => timeline.advance(10, walking).nearby
  assert.equal(next(), null)
  assert.deepEqual(next(), { kind: 'nearby', indices: [0, 1], numbers: [10, 8] })
  assert.deepEqual(next(), { kind: 'nearby', indices: [1, 2], numbers: [8, 22] })
  timeline.setRecords(records.map(record => ({ ...record })))
  assert.equal(next(), null)
  assert.deepEqual(next(), { kind: 'nearby', indices: [2, 1, 3], numbers: [22, 17, 13] })
  assert.deepEqual(next(), { kind: 'nearby', indices: [2, 1, 3, 4], numbers: [22, 17, 13, 26] })
  assert.deepEqual(next(), { kind: 'nearby', indices: [1, 3, 4, 0], numbers: [17, 13, 26, 27] })
  assert.equal(next(), null)
  assert.equal(next(), null)
})

test('review gatherings link only distinct in-roster people with actual reviews by merge time', () => {
  const timeline = createDeliveryTimeline([...contributors, { login: 'ci[bot]', githubId: '53' },
    { login: 'chen' }, { login: 'dani', githubId: '54' }, { login: 'eli', githubId: '55' }])
  const record = pr(10, '2025-02-03T12:00:00Z', 'alice', '51')
  timeline.setRecords([record])
  const delivery = timeline.advance(10, walking)
  const row = (login, githubId, submittedAt = record.mergedAt) => ({ login, githubId, submittedAt })
  const skipped = [row('outsider', 88), row('bob', 89), row('bob', 52, '2025-02-03T12:00:01Z'),
    row('dani', 54, 'unknown'), row('old-bot-name', 53), row('ci[bot]', 52), row('old-alice-name', 51)]
  assert.equal(timeline.reviewGathering(delivery, skipped), null)
  const reviews = [...skipped, row('old-bob-name', 52), row('BOB'), row('CHEN'), row('dani', 54), row('eli', 55)]
  assert.deepEqual(timeline.reviewGathering(delivery, reviews), { kind: 'review', indices: [0, 1, 3, 4], numbers: [10] })
})
