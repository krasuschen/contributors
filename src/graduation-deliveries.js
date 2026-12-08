import { createMergeRoster } from './graduation-merge-feed.js'

const nearbyWindow = 30 * 60 * 1000
const groupSize = 4
const leadIn = 0.6
const emptyQueue = Object.freeze([])
const mergeFields = ['number', 'title', 'author', 'authorId', 'mergedAt', 'mergeSha', 'url']
const isBot = login => /\[bot\]$/i.test(login || '')

// Seconds of idle time after a flight. A cluster of merges plays more quickly
// than a quiet stretch, even when the real release covers weeks.
function interval(from, to) {
  const minutes = (to - from) / 60000
  return 0.45 + Math.min(3, 0.45 * Math.log1p(minutes))
}

export function createDeliveryTimeline(contributors) {
  const roster = createMergeRoster(contributors)

  let queue = [], cursor = 0, remaining = 0, recent = []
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
        pr === current[i] || mergeFields.every(field => pr[field] === current[i][field]))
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
    get hasDeliveries() { return queue.length > 0 },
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
      if (changed) {
        cursor = 0
        remaining = leadIn
      }
      syncPending()
      return changed
    },
    // Advance only while the plaza is animating and the previous PR has landed.
    advance(seconds, isWalking) {
      if (!queue.length || !Number.isFinite(seconds) || seconds <= 0) return null
      remaining = Math.max(0, remaining - seconds)
      // Allow the replenished trails to appear before the first throw of a replay.
      if (cursor === queue.length && remaining <= leadIn) {
        cursor = 0
        syncPending()
      }
      if (remaining > 0) return null
      const delivery = queue[cursor]
      if (!isWalking(delivery.index)) return null
      if (cursor === 0) recent = []
      const nearby = nearbyGathering(delivery)
      pending[delivery.index] = pending[delivery.index].slice(1)
      cursor++
      remaining = cursor < queue.length ? interval(delivery.time, queue[cursor].time) : 4
      return { ...delivery, nearby }
    }
  }
}
