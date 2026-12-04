const SEED_CONTRIBUTORS = [
  ['hyoban', 113], ['MindOfqc', 69], ['lyzno1', 39], ['hjlarry', 34], ['yetuge', 34],
  ['shi-felix', 16], ['wylswz', 13], ['TINGyu123644', 10], ['crazywoola', 9], ['takatost', 8],
  ['laipz8200', 7], ['guchenhe', 6], ['zxhlyh', 5], ['iamjoel', 5],
  ['chx-dev', 4], ['ybalbert001', 4], ['kurokobo', 3], ['bowenliang123', 3], ['JzoNgKVO', 2], ['fatelei', 2]
]

export function demoCrowdCount() {
  if (!import.meta.env?.DEV || typeof location === 'undefined') return 0
  const raw = new URL(location.href).searchParams.get('demo')
  if (raw === null) return 0
  if (raw === '' || raw === 'true') return 48
  const parsed = Number(raw)
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(400, Math.floor(parsed)) : 0
}

function buildContributors(count, repository, tag) {
  const repoUrl = `https://github.com/${repository}`
  const list = []
  for (let i = 0; i < count; i++) {
    const seed = SEED_CONTRIBUTORS[i]
    let login, commits
    if (seed) {
      ;[login, commits] = seed
    } else {
      login = `builder-${String(i + 1).padStart(3, '0')}`
      const ratio = i / Math.max(1, count)
      if (ratio < 0.08) commits = 30 + ((i * 7) % 25)
      else if (ratio < 0.2) commits = 12 + ((i * 5) % 16)
      else if (ratio < 0.38) commits = 5 + ((i * 3) % 7)
      else if (ratio < 0.62) commits = 2 + (i % 3)
      else commits = 1
    }
    const sha = (i + 1).toString(16).padStart(40, 'a')
    list.push({
      login,
      githubId: String(100000 + i),
      count: commits,
      url: `${repoUrl}/commit/${sha}?tag=${encodeURIComponent(tag)}`
    })
  }
  return list.sort((a, b) => b.count - a.count || a.login.toLowerCase().localeCompare(b.login.toLowerCase(), 'en'))
}

export function buildDemoManifest(repository = 'langgenius/dify') {
  return {
    repository,
    complete: true,
    releases: [
      { tag: '1.9.0-demo', base: '1.8.0-demo', publishedAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' },
      { tag: '1.8.0-demo', base: null, publishedAt: '2026-11-15T10:00:00Z', updatedAt: '2026-11-15T10:00:00Z' }
    ]
  }
}

export function buildDemoSnapshot(entry, repository = 'langgenius/dify') {
  const count = demoCrowdCount()
  const scaled = entry.tag === '1.8.0-demo' ? Math.max(1, Math.round(count * 0.7)) : count
  const contributors = buildContributors(scaled, repository, entry.tag)
  const countedCommits = contributors.reduce((sum, c) => sum + c.count, 0)
  const repoUrl = `https://github.com/${repository}`
  const compareUrl = entry.base === null
    ? `${repoUrl}/commits/${encodeURIComponent(entry.tag)}`
    : `${repoUrl}/compare/${encodeURIComponent(entry.base)}...${encodeURIComponent(entry.tag)}`
  const prs = [18421, 18390, 18312].map(number => ({ number, url: `${repoUrl}/pull/${number}` }))
  return {
    status: 'ready',
    entry: { ...entry, prs },
    snapshot: {
      repository,
      base: entry.base,
      tag: entry.tag,
      baseSha: '1'.repeat(40),
      headSha: '2'.repeat(40),
      compareUrl,
      totalCommits: countedCommits,
      countedCommits,
      unattributedCommits: 0,
      botCommits: 0,
      contributors
    }
  }
}

export function buildDemoMerges(release) {
  const repoUrl = `https://github.com/${release.repository}`
  return {
    status: 'ready',
    records: [
      { number: 18421, title: 'feat(aquarium): add 2.5D developer aquarium & Dify net boat', url: `${repoUrl}/pull/18421`, mergedAt: '2026-12-01T09:15:00Z', author: 'hyoban' },
      { number: 18390, title: 'perf(plaza): reuse sprite atlas across graduation scenes', url: `${repoUrl}/pull/18390`, mergedAt: '2026-11-30T14:40:00Z', author: 'MindOfqc' },
      { number: 18312, title: 'fix(nav): polish release experience dropdown layout', url: `${repoUrl}/pull/18312`, mergedAt: '2026-11-28T08:20:00Z', author: 'lyzno1' }
    ]
  }
}
