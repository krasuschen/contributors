import assert from 'node:assert/strict'
import test from 'node:test'
import { createIssueMeetings } from '../src/graduation-issue-meetings.js'

const contributors = ['alice', 'bob', 'ci[bot]', 'chen', 'dia', 'eve'].map(login => ({ login }))
const issue = (repository = 'a/repo') => ({ repository, number: 7 })
const merge = (index, number, ...issues) => ({ index, record: { number, issues } })

test('only delivered PRs from distinct people in the same issue repository gather, including delayed links', () => {
  const meetings = createIssueMeetings(contributors)
  const rows = [merge(0, 101, issue()), merge(0, 102, issue()), merge(2, 103, issue()), merge(1, 104, issue('b/repo'))]
  meetings.setRecords(rows, true)
  for (const _ of rows) meetings.land()
  assert.equal(meetings.take(), null)
  const updated = rows.with(3, merge(1, 104, issue('A/Repo')))
  meetings.setRecords(updated, false)
  assert.deepEqual(meetings.take(), { kind: 'issue', issue: issue('A/Repo'), indices: [0, 1], numbers: [101, 104] })
  meetings.setRecords(updated, false)
  assert.equal(meetings.take(), null)
  for (const _ of rows) meetings.land()
  meetings.setRecords(rows, false)
  assert.equal(meetings.take(), null, 'removed links withdraw a queued meeting')
  meetings.setRecords(updated, false)
  assert.deepEqual(meetings.take().numbers, [101, 104])
})

test('busy meetings grow to four and a later author gets a place in the next group', () => {
  const meetings = createIssueMeetings(contributors)
  const rows = [0, 1, 3, 4, 5].map((index, i) => merge(index, i + 1, issue()))
  meetings.setRecords(rows, true)
  meetings.land()
  assert.equal(meetings.take(), null)
  for (const _ of rows.slice(1)) meetings.land()
  assert.deepEqual(meetings.take().indices, [0, 1, 3, 4])
  assert.deepEqual(meetings.take().indices, [4, 5])
  meetings.setRecords(rows, true)
  assert.equal(meetings.take(), null)
})
