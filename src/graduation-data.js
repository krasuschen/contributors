import { repositoryPattern } from './github.js'
import { isGraduationTag } from './graduation-releases.js'
import { buildDemoManifest, buildDemoSnapshot, demoCrowdCount } from './graduation-demo.js'

export function graduationDataPath(tag, baseSha, headSha) {
  const revision = baseSha && headSha ? '-' + baseSha + '-' + headSha : ''
  return 'data/release-photo-' + encodeURIComponent(tag) + revision + '.json'
}

export function snapshotPath(entry) {
  if (!isGraduationTag(entry?.tag)) return null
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

const releaseApi = '/api/graduation/releases'

function validRelease(entry) {
  return entry && isGraduationTag(entry.tag) && Number.isFinite(Date.parse(entry.publishedAt)) &&
    (entry.base === null || (typeof entry.base === 'string' && Boolean(entry.base)))
}

export async function loadGraduationManifest() {
  if (demoCrowdCount()) return buildDemoManifest()
  const url = new URL(releaseApi, document.baseURI)
  const response = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(60000) })
  const cooldown = cooldownSeconds(response)
  if (!cooldown && response.headers.get('Content-Type')?.includes('text/html')) {
    throw Object.assign(new Error('The release API returned a web page'), { missingApi: true })
  }
  if (!response.ok) throw Object.assign(new Error('Missing release directory'), { retryAfter: cooldown })
  const data = await response.json()
  if (!repositoryPattern.test(data?.repository) || !Array.isArray(data.releases) || !data.releases.every(validRelease)) {
    throw new Error('Invalid release directory')
  }
  if (response.status === 202 || data.complete === false) {
    data.complete = false
    const retryAfter = Number(response.headers.get('Retry-After'))
    if (Number.isFinite(retryAfter) && retryAfter > 0) data.retryAfter = retryAfter
  }
  data.releases.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
  return data
}

function validPhoto(result, requested, repository) {
  const { entry, snapshot } = result || {}
  if (result?.status !== 'ready' || !validRelease(entry) || entry.tag !== requested.tag ||
      !Array.isArray(entry.prs) || !entry.prs.every(pr => Number.isSafeInteger(pr?.number) && pr.number > 0 &&
        pr.url === `https://github.com/${repository}/pull/${pr.number}`)) return false
  const { tag, base } = entry
  const repoUrl = 'https://github.com/' + repository
  const compare = base === null ? repoUrl + '/commits/' + encodeURIComponent(tag)
    : repoUrl + '/compare/' + encodeURIComponent(base) + '...' + encodeURIComponent(tag)
  return snapshot?.tag === tag && snapshot.base === base && snapshot.repository === repository &&
    snapshot.compareUrl === compare &&
    [snapshot.countedCommits, snapshot.botCommits, snapshot.unattributedCommits, snapshot.totalCommits]
      .every(n => Number.isSafeInteger(n) && n >= 0) &&
    Array.isArray(snapshot.contributors) && snapshot.contributors.every(member =>
      typeof member?.login === 'string' && member.login && Number.isSafeInteger(member.count) && member.count > 0 &&
      typeof member.url === 'string' && member.url.startsWith(repoUrl + '/commit/'))
}

function waitToRetry(seconds, signal) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    function abort() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, seconds * 1000)
    signal.addEventListener('abort', abort, { once: true })
  })
}

function cooldownSeconds(response) {
  const seconds = Number(response.headers.get('Retry-After'))
  return response.status === 503 && Number.isFinite(seconds) && seconds > 0 ? seconds : 0
}

export async function loadGraduationSnapshot(entry, repository, signal, onPending) {
  if (demoCrowdCount()) return buildDemoSnapshot(entry, repository)
  const url = new URL(releaseApi + '/' + encodeURIComponent(entry.tag), document.baseURI)
  for (;;) {
    const response = await fetch(url, {
      cache: 'no-cache', signal: AbortSignal.any([signal, AbortSignal.timeout(75000)])
    })
    const cooldown = cooldownSeconds(response)
    if (!response.ok && !cooldown) throw new Error('Could not load release photo')
    const result = cooldown ? null : await response.json()
    if (response.ok && response.status !== 202) {
      if (!validPhoto(result, entry, repository)) throw new Error('Invalid release photo')
      return result
    }
    if (!cooldown && result?.status !== 'pending') throw new Error('Invalid release progress')
    onPending?.(cooldown)
    const seconds = cooldown || Number(response.headers.get('Retry-After'))
    await waitToRetry(Math.max(1, Math.min(3600, seconds || 3)), signal)
  }
}

// Returning to a recently opened edition or using it in comparison can reuse the
// validated result. A changed catalog revision always gets its own request.
export function createGraduationSnapshotLoader() {
  const recent = new Map()
  const ttl = 30_000
  return async (entry, repository, signal, onPending) => {
    signal.throwIfAborted()
    const key = JSON.stringify([repository, entry.tag, entry.base, entry.updatedAt])
    const cached = recent.get(key)
    recent.delete(key)
    if (cached && Date.now() - cached.at < ttl) {
      recent.set(key, cached)
      return cached.result
    }
    const result = await loadGraduationSnapshot(entry, repository, signal, onPending)
    signal.throwIfAborted()
    if (result.entry.updatedAt === entry.updatedAt && result.entry.base === entry.base) {
      recent.set(key, { result, at: Date.now() })
      if (recent.size > 6) recent.delete(recent.keys().next().value)
    }
    return result
  }
}

export function resolveGraduationRelease(releases, requested) {
  if (!requested) return releases[0]
  return releases.find(item => item.tag === requested)
    || releases.find(item => versionLabel(item.tag) === versionLabel(requested))
}

// Both focus and visibilitychange can fire when returning to a tab.
export function observeGraduationManifest(load, doc, browser) {
  let lastCheck = -Infinity
  let checking = false
  let scheduledRetry
  async function refresh() {
    if (checking) return
    scheduledRetry?.abort()
    checking = true
    lastCheck = Date.now()
    try {
      const retryAfter = await load()
      if (retryAfter > 0) {
        // Leave the request slot free while waiting. A manual or focus refresh
        // can start immediately and cancels this scheduled retry.
        scheduledRetry = new AbortController()
        waitToRetry(Math.max(1, Math.min(3600, retryAfter)), scheduledRetry.signal).then(refresh, () => {})
      }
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
