import { graduationDataPath, snapshotPath } from './graduation-data.js'
import { isGraduationTag } from './graduation-releases.js'
import { githubId } from './github.js'

export const releaseDirectoryPath = 'data/release-directory.json'
export const releasePhotosPath = 'data/release-photos.json'

const shaPattern = /^[a-f0-9]{40}$/i

export function validReleaseDirectory(data, repository) {
  if (data?.repository !== repository || !Array.isArray(data.releases) || !data.releases.length) return false
  const tags = new Set()
  return data.releases.every(entry => {
    if (!isGraduationTag(entry?.tag) || tags.has(entry.tag) || !Number.isFinite(Date.parse(entry.publishedAt)) ||
        !Number.isFinite(Date.parse(entry.updatedAt)) ||
        !(entry.base === null || (typeof entry.base === 'string' && entry.base))) return false
    tags.add(entry.tag)
    return true
  })
}

export function validPhotoEntries(data, repository) {
  if (data?.repository !== repository || !Array.isArray(data.releases) || !data.releases.length) return false
  const tags = new Set()
  return data.releases.every(entry => {
    if (!snapshotPath(entry) || tags.has(entry.tag) || typeof entry.base !== 'string' || !entry.base ||
        !Number.isFinite(Date.parse(entry.publishedAt)) || !Array.isArray(entry.prs) ||
        !entry.prs.every(pr => Number.isSafeInteger(pr?.number) && pr.number > 0 &&
          pr.url === 'https://github.com/' + repository + '/pull/' + pr.number)) return false
    tags.add(entry.tag)
    return true
  })
}

export function validPreparedPhoto(data, repository, entry) {
  const repoUrl = 'https://github.com/' + repository
  const compare = repoUrl + '/compare/' + encodeURIComponent(entry.base) + '...' + encodeURIComponent(entry.tag)
  if (!data || data.repository !== repository || data.tag !== entry.tag || data.base !== entry.base ||
      !shaPattern.test(data.baseSha) || !shaPattern.test(data.headSha) || data.compareUrl !== compare ||
      !Array.isArray(data.contributors)) return false
  if (entry.snapshot && entry.snapshot !== graduationDataPath(entry.tag, data.baseSha, data.headSha)) return false
  const counts = [data.totalCommits, data.countedCommits, data.unattributedCommits, data.botCommits]
  if (!counts.every(n => Number.isSafeInteger(n) && n >= 0) ||
      data.totalCommits !== data.countedCommits + data.unattributedCommits + data.botCommits) return false
  const ids = new Set()
  const handles = new Map()
  const commitPrefix = repoUrl + '/commit/'
  let sum = 0
  let previousCount = Infinity
  for (const member of data.contributors) {
    if (typeof member?.login !== 'string' || !member.login ||
        !Number.isSafeInteger(member.count) || member.count <= 0 || member.count > previousCount ||
        typeof member.url !== 'string' || !member.url.startsWith(commitPrefix) ||
        !shaPattern.test(member.url.slice(commitPrefix.length))) return false
    previousCount = member.count
    const id = githubId(member.githubId)
    const handle = member.login.toLowerCase()
    // Old photos have only handles. A reused handle is unambiguous when both IDs are known.
    if ((id && ids.has(id)) || (handles.has(handle) && (!id || !handles.get(handle)))) return false
    if (id) ids.add(id)
    handles.set(handle, id)
    sum += member.count
  }
  return sum === data.countedCommits
}

async function readAsset(env, origin, path) {
  if (!env.ASSETS) return null
  try {
    const response = await env.ASSETS.fetch(new Request(new URL('/' + path, origin)))
    return response.ok && response.headers.get('Content-Type')?.includes('json') ? await response.json() : null
  } catch {
    return null
  }
}

export async function readPreparedDirectory(env, origin, repository) {
  const directory = await readAsset(env, origin, releaseDirectoryPath)
  return validReleaseDirectory(directory, repository) ? directory : null
}

export async function readPreparedPhoto(env, origin, repository, release) {
  const manifest = await readAsset(env, origin, releasePhotosPath)
  if (!validPhotoEntries(manifest, repository)) return null
  const entry = manifest.releases.find(item => item.tag === release.tag && item.base === release.base)
  if (!entry) return null
  const snapshot = await readAsset(env, origin, snapshotPath(entry))
  if (!validPreparedPhoto(snapshot, repository, entry)) return null
  return { status: 'ready', entry: { ...release, ...entry }, snapshot, verifiedAt: Date.parse(manifest.generatedAt) || 0 }
}
