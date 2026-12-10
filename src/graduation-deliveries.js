import { createMergeRoster } from './graduation-merge-feed.js'
import { sameIssues } from './graduation-issue-links.js'
import { createIssueMeetings } from './graduation-issue-meetings.js'

const nearbyWindow = 30 * 60 * 1000
const groupSize = 4
const leadIn = 1.2
const regrowthSeconds = 1
const celebrationSeconds = 1
const emptyQueue = Object.freeze([])
const mergeFields = ['number', 'title', 'author', 'authorId', 'mergedAt', 'mergeSha', 'url']
const isBot = login => /\[bot\]$/i.test(login || '')

function scheduleRound(queue) {
  if (!queue.length) return null
  const period = queue.length <= 5 ? 10 : queue.length <= 30 ? 30 : 60
  // Equal flight durations preserve the order of arrivals even when throws overlap.
  const flightSeconds = Math.max(.7, Math.min(1.9, 3 * period / queue.length))
  const lastThrow = period - flightSeconds - celebrationSeconds
  const offsets = [0]
  let total = 0
  for (let i = 1; i < queue.length; i++) {
    const minutes = (queue[i].time - queue[i - 1].time) / 60000
    total += 1 + Math.min(4, Math.log1p(minutes))
    offsets.push(total)
  }
  const throws = offsets.map(weight => total ? leadIn + (lastThrow - leadIn) * weight / total : lastThrow)
  return { period, flightSeconds, throws }
}

export function createDeliveryTimeline(contributors) {
  const roster = createMergeRoster(contributors)
  const issueMeetings = createIssueMeetings(contributors)

  let queue = [], cursor = 0, elapsed = 0, recent = [], schedule, replay = false
  let received = 0
  const pending = contributors.map(() => emptyQueue)

  function syncPending() {
    const byAuthor = contributors.map(() => [])
    for (let i = cursor; i < queue.length; i++) {
      const { record, index } = queue[i]
      byAuthor[index].push(record)
    }
    byAuthor.forEach((records, index) => {
      const current = pending[index]
      // A metadata edit needs fresh cube and review rows without restarting the playhead.
      const unchanged = current.length === records.length && records.every((pr, i) =>
        pr === current[i] || (mergeFields.every(field => pr[field] === current[i][field]) && sameIssues(pr.issues, current[i].issues)))
      if (!unchanged) pending[index] = records.length ? records : emptyQueue
    })
  }

  function nearbyGathering(delivery) {
    if (isBot(delivery.record.author) || isBot(contributors[delivery.index].login)) return null
    // Keep one concrete PR per walker, including the one about to be delivered.
    const previous = recent
    recent = previous.filter(other => other.index !== delivery.index && delivery.time - other.time <= nearbyWindow)
    recent.push(delivery)
    if (recent.length > groupSize) recent.shift()
    if (recent.length < 2) return null
    if (recent.length === previous.length && previous.some(item => item.index === delivery.index)) return null
    return { kind: 'nearby', indices: recent.map(item => item.index), numbers: recent.map(item => item.record.number) }
  }

  return {
    issueMeetings,
    receive() {
      received++
      issueMeetings.land()
    },
    get repairProgress() { return queue.length ? received / queue.length : 1 },
    get hasDeliveries() { return queue.length > 0 },
    get celebration() {
      if (!schedule || cursor < queue.length) return 0
      return Math.max(0, 1 - (schedule.period - elapsed) / celebrationSeconds)
    },
    get regrowth() { return replay ? Math.min(1, elapsed / regrowthSeconds) : 1 },
    pendingFor(index) { return pending[index] ?? emptyQueue },
    reviewGathering(delivery, reviews) {
      const { index, record, time } = delivery
      if (isBot(record.author) || isBot(contributors[index].login)) return null
      const indices = new Set([index])
      for (const review of reviews) {
        if (!(Date.parse(review.submittedAt) <= time) || isBot(review.login)) continue
        const reviewer = roster.authorIndex({ author: review.login, authorId: review.githubId })
        if (reviewer != null && !isBot(contributors[reviewer].login)) indices.add(reviewer)
        if (indices.size === groupSize) break
      }
      return indices.size > 1 ? { kind: 'review', indices: [...indices], numbers: [record.number] } : null
    },
    // Accept completed release records. Partial batches may still omit earlier merges.
    setRecords(records) {
      const next = roster.ordered(records)
      const changed = next.length !== queue.length || next.some(({ record, index, time }, i) =>
        record.number !== queue[i].record.number || index !== queue[i].index || time !== queue[i].time)
      queue = next
      issueMeetings.setRecords(next, changed)
      if (changed) {
        schedule = scheduleRound(queue)
        cursor = received = 0
        elapsed = 0
        replay = false
        recent = []
      }
      syncPending()
      return changed
    },
    advance(seconds, onThrow, advanceFlights) {
      if (!schedule || !Number.isFinite(seconds) || seconds <= 0) return
      const { period, throws, flightSeconds } = schedule
      // A suspended renderer can miss entire repeats. Resume at the right phase.
      const delta = seconds >= 2 * period ? period + seconds % period : seconds
      let end = elapsed + delta
      let next = throws[cursor] ?? period
      while (next <= end) {
        advanceFlights?.(next - elapsed)
        elapsed = next
        if (cursor === queue.length) {
          end -= period
          elapsed = cursor = received = 0
          recent = []
          replay = true
          syncPending()
        } else {
          const delivery = queue[cursor++]
          pending[delivery.index] = pending[delivery.index].slice(1)
          onThrow({ ...delivery, nearby: nearbyGathering(delivery) }, flightSeconds)
        }
        next = throws[cursor] ?? period
      }
      advanceFlights?.(end - elapsed)
      elapsed = end
    }
  }
}
