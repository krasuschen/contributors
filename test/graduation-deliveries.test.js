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
