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

export async function loadGraduationManifest() {
  const url = new URL('data/release-photos.json', document.baseURI)
  const response = await fetch(url, { cache: 'no-cache' })
  if (!response.ok) throw new Error('Missing release directory')
  const data = await response.json()
  const releases = data?.releases
  if (!data?.repository || !Array.isArray(releases) ||
      releases.some(item => !item?.tag || !item.base || !Number.isFinite(Date.parse(item.publishedAt)))) {
    throw new Error('Invalid release directory')
  }
  releases.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
  return { repository: data.repository, releases }
}
