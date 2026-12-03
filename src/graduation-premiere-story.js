const maxChapters = 4
export const chapterSeconds = 3

// Keep each UTC day's merges together when a nearby day boundary is available.
export function premiereChapters(records) {
  const count = Math.min(maxChapters, Math.ceil(records.length / 8))
  const dates = records.map(record => new Date(record.mergedAt).toISOString().slice(0, 10))
  const dayStarts = dates.flatMap((date, i) => i && date !== dates[i - 1] ? [i] : [])
  const chapters = []
  let start = 0
  for (let i = 1; i <= count; i++) {
    const target = Math.round(records.length * i / count)
    let end = target
    if (i < count) {
      const radius = Math.max(1, Math.floor(records.length / count / 3))
      const nearby = dayStarts.filter(j => j > start && j <= records.length - (count - i) && Math.abs(j - target) <= radius)
      if (nearby.length) end = nearby.reduce((best, j) => Math.abs(j - target) < Math.abs(best - target) ? j : best)
    }

    // Sample the whole chapter, giving different authors a turn on screen together.
    const featured = [], seen = new Set()
    const lanes = Math.min(end - start, 4)
    for (let lane = 0; lane < lanes; lane++) {
      const begin = start + Math.floor((end - start) * lane / lanes)
      const stop = start + Math.floor((end - start) * (lane + 1) / lanes)
      let selected
      for (let j = begin; j < stop; j++) {
        const pr = records[j]
        const identity = pr.authorId == null ? pr.author?.toLowerCase() : 'id:' + pr.authorId
        if (identity && seen.has(identity)) continue
        selected ??= { index: j, identity }
        if (pr.author && !/\[bot\]$/i.test(pr.author)) {
          selected = { index: j, identity }
          break
        }
      }
      if (selected) {
        featured.push(selected.index)
        if (selected.identity) seen.add(selected.identity)
      }
    }
    chapters.push({ start, end, featured })
    start = end
  }
  return chapters
}
