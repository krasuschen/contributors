// Dify also publishes numbered fixes (e.g. 0.9.1-fix1 and 1.10.1-fix.1) as stable releases.
function version(tag) {
  const match = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:hot)?fix\.?(\d+))?(?:\+[\da-z-]+(?:\.[\da-z-]+)*)?$/i.exec(tag)
  return match && match.slice(1).map(part => Number(part || 0))
}

export function isGraduationTag(tag) {
  return typeof tag === 'string' && Boolean(version(tag))
}

function compareVersions(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]
}

export const featuredTags = ['1.0.0', '1.0.1']

export function stablePhotoReleases(releases) {
  return releases.filter(item =>
    !item.draft && !item.prerelease && Number.isFinite(Date.parse(item.published_at)) && isGraduationTag(item.tag_name)
  ).sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at) || a.tag_name.localeCompare(b.tag_name))
}

export function photoReleases(releases, featured = featuredTags) {
  const stable = stablePhotoReleases(releases)
  const selected = new Set(stable.slice(0, 3).map(item => item.tag_name))
  for (const tag of featured) {
    const historical = stable.find(item => item.tag_name === tag || item.tag_name === 'v' + tag)
    if (historical) selected.add(historical.tag_name)
  }
  return stable.filter(item => selected.has(item.tag_name))
}

export function graduationDirectory(repository, releases) {
  const stable = stablePhotoReleases(releases)
  return {
    repository,
    releases: stable.map(item => ({
      tag: item.tag_name,
      base: item.base || releaseBase(repository, item, stable, { allowInitial: true }),
      publishedAt: item.published_at,
      updatedAt: item.updated_at || item.published_at
    }))
  }
}

function githubPath(value, repository) {
  try {
    const url = new URL(value)
    const prefix = '/' + repository + '/'
    if (url.origin === 'https://github.com' && !url.username && !url.password && url.pathname.toLowerCase().startsWith(prefix.toLowerCase())) {
      return decodeURIComponent(url.pathname.slice(prefix.length))
    }
  } catch {
    // Ignore malformed URLs in release prose.
  }
  return ''
}

export function changelogBase(repository, release) {
  const tag = release.tag_name
  // Accept a comparison only from the official Full Changelog passage for this release.
  const passages = (release.body || '').matchAll(/\bfull changelog\b[^\n]*(?:\n[^\n]*)?/gi)
  for (const [passage] of passages) {
    for (const [url] of passage.matchAll(/https?:\/\/[^\s<>\]"')]+/gi)) {
      const path = githubPath(url, repository)
      const match = /^compare\/(.+?)\.\.\.(.+)$/.exec(path)
      if (match && match[2] === tag && match[1] !== tag && !/[:\s]|\.\./.test(match[1])) return match[1]
    }
  }
  return null
}

export function releaseBase(repository, release, releases, { allowInitial = false } = {}) {
  const explicit = changelogBase(repository, release)
  if (explicit) return explicit
  const target = version(release.tag_name)
  let predecessor
  for (const item of releases) {
    const parts = version(item.tag_name)
    const published = Date.parse(item.published_at)
    if (item.draft || item.prerelease || !Number.isFinite(published) || published > Date.parse(release.published_at) ||
        !parts || compareVersions(parts, target) >= 0) continue
    if (!predecessor || compareVersions(parts, version(predecessor.tag_name)) > 0) predecessor = item
  }
  if (!predecessor && !allowInitial) throw new Error('No published comparison or earlier stable release found for ' + release.tag_name)
  return predecessor?.tag_name ?? null
}

// GitHub renders shorthand references into /pull/ or /issues/ links. Keep only verified
// pull paths and return plain data. The upstream HTML never enters our web page.
export function releasePullRequests(repository, release) {
  const links = release.body_html
    ? [...release.body_html.matchAll(/<a\b[^>]*?\shref\s*=\s*(["'])([^"']+)\1/gi)].map(match => match[2])
    : [...(release.body || '').matchAll(/https?:\/\/[^\s<>\]"')]+/gi)].map(match => match[0])
  const prs = new Map()
  for (const url of links) {
    const match = /^pull\/([1-9]\d*)\/?$/.exec(githubPath(url, repository))
    if (!match) continue
    const number = Number(match[1])
    if (Number.isSafeInteger(number)) prs.set(number, { number, url: 'https://github.com/' + repository + '/pull/' + number })
  }
  return [...prs.values()]
}
