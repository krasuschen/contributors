export function graduationDataPath(tag, baseSha, headSha) {
  const revision = baseSha && headSha ? '-' + baseSha + '-' + headSha : ''
  return 'data/release-photo-' + encodeURIComponent(tag) + revision + '.json'
}

export function snapshotPath(entry) {
  if (!entry || !/^v?\d+\.\d+\.\d+(?:\+[a-z0-9.-]+)?$/i.test(entry.tag)) return null
  if (entry.snapshot === undefined) return graduationDataPath(entry.tag)
  if (typeof entry.snapshot !== 'string') return null
  const revision = /-([a-f0-9]{40})-([a-f0-9]{40})\.json$/.exec(entry.snapshot)
  if (!revision || graduationDataPath(entry.tag, revision[1], revision[2]) !== entry.snapshot) {
    return null
  }
  return entry.snapshot
}

export function versionLabel(tag) {
  return /^\d/.test(tag) ? 'v' + tag : tag
}

function validRelease(entry, repository) {
  if (!snapshotPath(entry) || typeof entry.base !== 'string' || !entry.base || !Number.isFinite(Date.parse(entry.publishedAt))) return false
  if (entry.prs === undefined) return true
  return Array.isArray(entry.prs) && entry.prs.every(pr => Number.isSafeInteger(pr?.number) &&
    pr.number > 0 && pr.url === `https://github.com/${repository}/pull/${pr.number}`)
}

export async function loadGraduationManifest() {
  const url = new URL('data/release-photos.json', document.baseURI)
  const response = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error('Missing release directory')
  const data = await response.json()
  const releases = data?.releases
  if (!data?.repository || !Array.isArray(releases) || !releases.every(entry => validRelease(entry, data.repository))) {
    throw new Error('Invalid release directory')
  }
  releases.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
  return { repository: data.repository, releases }
}

// Old deployments used a per-tag URL. A revisioned entry additionally pins
// both commits, so its payload can be reused even as later releases arrive.
export async function loadGraduationSnapshot(entry, repository, signal) {
  const path = snapshotPath(entry)
  if (!path) throw new Error('Invalid release snapshot path')
  const response = await fetch(new URL(path, document.baseURI), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    cache: entry.snapshot ? 'default' : 'no-cache'
  })
  if (!response.ok) throw new Error('Missing release snapshot')
  const data = await response.json()
  const commitPrefix = `https://github.com/${repository}/commit/`
  const compare = `https://github.com/${repository}/compare/${encodeURIComponent(entry.base)}...${encodeURIComponent(entry.tag)}`
  if (data?.tag !== entry.tag || data.base !== entry.base || data.repository !== repository || data.compareUrl !== compare ||
      (entry.snapshot && path !== graduationDataPath(data.tag, data.baseSha, data.headSha)) ||
      ![data.countedCommits, data.botCommits, data.unattributedCommits, data.totalCommits].every(n => Number.isSafeInteger(n) && n >= 0) ||
      !Array.isArray(data.contributors) || !data.contributors.every(member => typeof member?.login === 'string' && member.login &&
        Number.isSafeInteger(member.count) && member.count > 0 && typeof member.url === 'string' && member.url.startsWith(commitPrefix))) {
    throw new Error('Invalid release snapshot')
  }
  return data
}

export function resolveGraduationRelease(releases, requested, visited) {
  if (!requested) return releases[0]
  return releases.find(item => item.tag === requested) || visited.get(requested)
    || releases.find(item => versionLabel(item.tag) === versionLabel(requested))
    || releases[0]
}

// Both focus and visibilitychange can fire when returning to a tab.
export function observeGraduationManifest(load, doc, browser) {
  let lastCheck = -Infinity
  let checking = false
  async function refresh() {
    if (checking) return
    checking = true
    lastCheck = Date.now()
    try {
      await load()
    } finally {
      checking = false
    }
  }
  function checkIfVisible() {
    if (!doc.hidden && Date.now() - lastCheck >= 60_000) return refresh()
  }
  browser.setInterval(checkIfVisible, 15 * 60_000)
  browser.addEventListener('focus', checkIfVisible)
  doc.addEventListener('visibilitychange', checkIfVisible)
  return refresh
}
