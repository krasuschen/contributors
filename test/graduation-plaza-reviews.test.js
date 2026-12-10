import assert from 'node:assert/strict'
import test from 'node:test'
import { createPlazaReviews } from '../src/graduation-plaza-reviews.js'

const record = { number: 10, mergedAt: '2025-02-02T00:00:00Z' }
const next = { ...record, number: 11 }
const review = (id, submittedAt = record.mergedAt) => ({
  id, login: 'dev' + id, githubId: String(id), submittedAt, state: 'COMMENTED', excerpt: 'Review ' + id
})
const ready = (reviews, nextPage = null) => Response.json({ status: 'ready', reviews, nextPage })
const pending = seconds => new Response(null, { status: 202, headers: { 'Retry-After': String(seconds) } })
const flush = () => new Promise(resolve => setImmediate(resolve))

test('a delivered PR uses verified pre-merge reviews immediately, and resumes a large history on a later lap', async t => {
  let clock = 10000
  t.mock.method(Date, 'now', () => clock)
  const requests = []
  t.mock.method(globalThis, 'fetch', async path => {
    requests.push(path)
    return requests.length === 1
      ? ready([review(1), review(2, '2025-02-03'), { ...review(3), login: null, githubId: null }], 2)
      : ready([review(1), review(4)])
  })
  const reviews = createPlazaReviews({ tag: '1.0.0' })
  assert.equal(requests.length, 0)
  const first = await reviews.forDelivery(record)
  assert.deepEqual(first.map(r => r.id), [1])
  assert.equal(Object.hasOwn(first[0], 'excerpt'), false)
  assert.deepEqual(await reviews.forDelivery(record), first)
  clock += 10000
  assert.deepEqual((await reviews.forDelivery(record)).map(r => r.id), [1, 4])
  clock += 10000
  assert.deepEqual((await reviews.forDelivery(record)).map(r => r.id), [1, 4])
  assert.deepEqual(requests, [1, 2].map(page => '/api/graduation/releases/1.0.0/merges/10/reviews?page=' + page))
})

test('a cold page retries once for the current PR; a long Retry-After also gates other PRs', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  const requests = []
  t.mock.method(globalThis, 'fetch', async path => {
    requests.push(path)
    if (requests.length === 1) return pending(2)
    if (requests.length === 2) return pending(120)
    return ready([])
  })
  const reviews = createPlazaReviews({ tag: '1.0.0' })
  const lookup = reviews.forDelivery(record)
  assert.equal(reviews.forDelivery(record), lookup)
  await flush()
  t.mock.timers.tick(2000)
  assert.deepEqual(await lookup, [])
  assert.deepEqual(await reviews.forDelivery(next), [])
  t.mock.timers.tick(119999)
  assert.deepEqual(await reviews.forDelivery(next), [])
  assert.equal(requests.length, 2)
  t.mock.timers.tick(1)
  assert.deepEqual(await reviews.forDelivery(next), [])
  assert.equal(requests.length, 3)
  t.mock.timers.tick(100000)
  assert.deepEqual(await reviews.forDelivery(next), [])
  assert.equal(requests.length, 3)
})

test('superseded PRs and pauses discard late evidence and cancel scheduled cold-page retries', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  let finish, signal
  const urls = []
  t.mock.method(globalThis, 'fetch', (url, options) => {
    urls.push(url)
    if (urls.length === 1) {
      signal = options.signal
      return new Promise(resolve => { finish = resolve })
    }
    return pending(2)
  })
  const reviews = createPlazaReviews({ tag: '1.0.0' })
  const first = reviews.forDelivery(record)
  t.mock.timers.tick(7000)
  const second = reviews.forDelivery(next)
  assert.equal(signal.aborted, true)
  finish(ready([review(1)]))
  assert.deepEqual(await first, [])
  await flush()
  reviews.cancel()
  assert.deepEqual(await second, [])
  t.mock.timers.tick(100000)
  assert.equal(urls.length, 2)
})

test('two fast consecutive deliveries each get a review lookup if the second stays current', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  const request = t.mock.method(globalThis, 'fetch', async () => ready([review(1)]))
  const reviews = createPlazaReviews({ tag: '1.0.0' })
  await reviews.forDelivery(record)
  t.mock.timers.tick(4000)
  const current = reviews.forDelivery(next)
  assert.equal(request.mock.callCount(), 1)
  t.mock.timers.tick(2000)
  assert.equal((await current)[0].login, 'dev1')
  assert.equal(request.mock.callCount(), 2)
})
