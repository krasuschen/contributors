export function graduationDataPath(tag) {
  return 'data/release-photo-' + encodeURIComponent(tag) + '.json'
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
