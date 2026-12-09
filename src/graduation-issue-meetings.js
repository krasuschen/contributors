// Match verified issue links across the whole release. Schedule a meeting when a
// second author delivers, and expand it if more authors arrive before it starts.
export function createIssueMeetings(contributors) {
  let events = [], landed = 0
  const waiting = new Map(), shown = new Map()
  const includes = (a, b) => a && b.numbers.every(n => a.numbers.includes(n))

  function enqueue({ key, group }) {
    if (!includes(shown.get(key), group) && !includes(waiting.get(key), group)) waiting.set(key, group)
  }

  return {
    setRecords(ordered, reset) {
      if (reset) {
        landed = 0
        shown.clear()
        waiting.clear()
      }
      const issues = new Map(), latest = new Map()
      events = ordered.map(({ record, index }) => {
        const entries = []
        if (/\[bot\]$/i.test(record.author) || /\[bot\]$/i.test(contributors[index].login)) return entries
        for (const issue of record.issues || []) {
          const id = issue.repository.toLowerCase() + '#' + issue.number
          if (!issues.has(id)) issues.set(id, { authors: new Set(), members: [], batch: 0 })
          const party = issues.get(id)
          if (party.authors.has(index)) continue
          party.authors.add(index)
          // Four people fit at a meeting point. One returning author connects successive groups.
          if (party.members.length === 4) {
            party.members = party.members.slice(-1)
            party.batch++
          }
          party.members.push({ index, number: record.number })
          if (party.members.length < 2) continue
          const key = id + '/' + party.batch
          const group = { kind: 'issue', issue, indices: party.members.map(m => m.index), numbers: party.members.map(m => m.number) }
          entries.push({ key, group })
          latest.set(key, group)
        }
        return entries
      })
      // A refresh can add or retract links after the corresponding PRs landed.
      for (const [key, group] of waiting) if (!includes(latest.get(key), group)) waiting.delete(key)
      for (let i = 0; i < landed; i++) events[i].forEach(enqueue)
    },
    land() {
      if (landed === events.length) {
        landed = 0
        shown.clear()
      }
      events[landed++]?.forEach(enqueue)
    },
    take() {
      const entry = waiting.entries().next().value
      if (!entry) return null
      const [key, group] = entry
      waiting.delete(key)
      shown.set(key, group)
      return group
    }
  }
}
