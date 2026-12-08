import { chronologicalMerges, findMergeAuthor } from './graduation-merge-feed.js'
import { githubId } from './github.js'

// Seconds of idle time after a flight. A cluster of merges plays more quickly
// than a quiet stretch, even when the real release covers weeks.
function interval(from, to) {
  const minutes = (to - from) / 60000
  return 0.45 + Math.min(3, 0.45 * Math.log1p(minutes))
}

export function createDeliveryTimeline(contributors) {
  const byId = new Map(), byLogin = new Map()
  const memberId = index => contributors[index].githubId
  contributors.forEach((person, index) => {
    const login = person.login.toLowerCase(), id = githubId(person.githubId)
    byLogin.set(login, byLogin.has(login) ? null : index)
    if (id) byId.set(id, index)
  })

  let queue = [], cursor = 0, remaining = 0
  return {
    get hasDeliveries() { return queue.length > 0 },
    // Accept completed release records. Partial batches may still omit earlier merges.
    setRecords(records) {
      const known = new Map()
      for (const record of records) {
        if (Number.isSafeInteger(record?.number) && record.number > 0 && Number.isFinite(Date.parse(record.mergedAt))) {
          known.set(record.number, record)
        }
      }
      const next = []
      for (const record of chronologicalMerges(known.values())) {
        const index = findMergeAuthor(record, byId, byLogin, memberId)
        if (index != null) next.push({ record, index, time: Date.parse(record.mergedAt) })
      }
      const changed = next.length !== queue.length || next.some(({ record, index, time }, i) =>
        record.number !== queue[i].record.number || index !== queue[i].index || time !== queue[i].time)
      queue = next
      if (changed) {
        cursor = 0
        remaining = 0.6
      }
      return changed
    },
    // Advance only while the plaza is animating and the previous PR has landed.
    advance(seconds, isWalking) {
      if (!queue.length || !Number.isFinite(seconds) || seconds <= 0) return null
      remaining = Math.max(0, remaining - seconds)
      const delivery = queue[cursor]
      if (remaining > 0 || !isWalking(delivery.index)) return null
      cursor = (cursor + 1) % queue.length
      remaining = cursor ? interval(delivery.time, queue[cursor].time) : 4
      return delivery
    }
  }
}
