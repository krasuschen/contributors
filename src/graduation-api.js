import { readPreparedDirectory, readPreparedPhoto } from './graduation-assets.js'
import { getGraduationCatalog } from './graduation-catalog.js'
import { getGraduationPhoto } from './graduation-history.js'
import { getGraduationMerges } from './graduation-merges.js'
import { getGraduationReviews } from './graduation-reviews.js'
import { isGraduationTag } from './graduation-releases.js'

export const graduationApiPath = '/api/graduation/releases'

const defaultRepository = 'langgenius/dify'

function newestUpdate(directory) {
  return Math.max(0, ...directory.releases.map(entry => Date.parse(entry.updatedAt || entry.publishedAt) || 0))
}

async function withReleaseStorage(operation) {
  try {
    return await operation()
  } catch (error) {
    console.warn({ event: 'graduation_unavailable', message: error.message })
    return null
  }
}

export async function graduationApi(request, env, ctx) {
  const headers = { 'Cache-Control': 'no-store' }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } })
  }
  function json(data, status = 200, extra = {}) {
    const options = { status, headers: { ...headers, ...extra, 'Content-Type': 'application/json; charset=utf-8' } }
    return new Response(request.method === 'HEAD' ? null : JSON.stringify(data), options)
  }
  const url = new URL(request.url)
  const path = url.pathname
  let tag = null
  let merges = false
  let reviewNumber, page
  if (path !== graduationApiPath) {
    const parts = path.slice(graduationApiPath.length + 1).split('/')
    merges = parts.length === 2 && parts[1] === 'merges'
    if (parts.length === 4 && parts[1] === 'merges' && parts[3] === 'reviews' && /^[1-9]\d*$/.test(parts[2])) {
      reviewNumber = Number(parts[2])
      const value = url.searchParams.get('page') ?? '1'
      page = Number(value)
      if (!Number.isSafeInteger(reviewNumber) || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(page)) {
        return json({ error: 'unknownReviewPage' }, 404)
      }
    } else if (parts.length !== 1 && !merges) return json({ error: 'unknownRelease' }, 404)
    try {
      tag = decodeURIComponent(parts[0])
    } catch {
      return json({ error: 'unknownRelease' }, 404)
    }
    if (!isGraduationTag(tag)) return json({ error: 'unknownRelease' }, 404)
  }
  function pending(data = {}, seconds = 5) {
    return json({ status: 'pending', ...data }, 202, { 'Retry-After': String(seconds) })
  }
  function prepare(operation) {
    if (env.DB && ctx && request.method === 'GET') ctx.waitUntil(withReleaseStorage(operation))
  }
  const repository = env.SOURCE_REPOSITORY || defaultRepository
  const [cached, prepared] = await Promise.all([
    env.DB ? withReleaseStorage(() => getGraduationCatalog(env, { cacheOnly: true })) : null,
    readPreparedDirectory(env, request.url, repository)
  ])
  const catalog = prepared && (!cached || newestUpdate(prepared) > newestUpdate(cached)) ? prepared : cached
  if (!catalog) {
    prepare(() => getGraduationCatalog(env))
    const partial = tag === null ? { repository, releases: [], complete: false } : merges ? { records: [] } : {}
    return pending(partial, 15)
  }
  if (tag === null) return json(catalog)
  const entry = catalog.releases.find(release => release.tag === tag)
  if (!entry) {
    prepare(() => getGraduationCatalog(env))
    return json({ error: 'unknownRelease' }, 404)
  }
  const [saved, bundled] = await Promise.all([
    env.DB ? withReleaseStorage(() => getGraduationPhoto(env, entry, { cacheOnly: true })) : null,
    readPreparedPhoto(env, request.url, repository, entry)
  ])
  const photo = saved?.status === 'ready' && (!bundled || (saved.verifiedAt || 0) >= bundled.verifiedAt) ? saved : bundled
  if (!merges && !reviewNumber && photo) {
    if (photo === saved && saved.needsRefresh) prepare(() => getGraduationPhoto(env, entry))
    return json({ status: photo.status, entry: photo.entry, snapshot: photo.snapshot })
  }
  if ((merges || reviewNumber) && env.DB) {
    const load = cacheOnly => reviewNumber
      ? getGraduationReviews(env, entry, reviewNumber, page, { photo, cacheOnly })
      : getGraduationMerges(env, entry, { photo, cacheOnly })
    const result = await withReleaseStorage(() => load(true))
    if (result?.status === 'missing') return json({ error: 'unknownReviewPage' }, 404)
    if (result?.status === 'ready') {
      const { needsRefresh, ...body } = result
      if (needsRefresh) prepare(() => load(false))
      return json(body)
    }
    const retryAfter = result?.retryAfter || 5
    if (retryAfter <= 5) prepare(() => load(false))
    return pending(merges ? { records: result?.records || [] } : {}, retryAfter)
  }
  const retryAfter = saved?.retryAfter || 5
  if (retryAfter <= 5) prepare(() => getGraduationPhoto(env, entry))
  return pending(merges ? { records: [] } : {}, retryAfter)
}
