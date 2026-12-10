import { cachedGraduationResponse, graduationCacheKey, releaseDigest } from './graduation-cache.js'
import { readPreparedDirectory, readPreparedPhoto } from './graduation-assets.js'
import { getGraduationCatalog } from './graduation-catalog.js'
import { getGraduationPhoto } from './graduation-history.js'
import { getGraduationIssues } from './graduation-issues.js'
import { getGraduationMerges } from './graduation-merges.js'
import { getGraduationReviews } from './graduation-reviews.js'
import { isGraduationTag } from './graduation-releases.js'

export const graduationApiPath = '/api/graduation/releases'

const defaultRepository = 'langgenius/dify'

function newestUpdate(directory) {
  return directory.releases.reduce((latest, entry) =>
    Math.max(latest, Date.parse(entry.updatedAt || entry.publishedAt) || 0), 0)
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
  async function json(data, status = 200, extra = {}, ttl = 0) {
    const body = request.method === 'GET' || ttl ? JSON.stringify(data) : null
    const responseHeaders = { ...headers, ...extra, 'Content-Type': 'application/json; charset=utf-8' }
    if (ttl) {
      responseHeaders['Cache-Control'] = `public, max-age=${ttl}`
      responseHeaders.ETag = '"' + await releaseDigest(body) + '"'
    }
    return { response: new Response(request.method === 'HEAD' ? null : body, { status, headers: responseHeaders }), ttl }
  }
  const invalid = async error => (await json({ error }, 404)).response
  const url = new URL(request.url)
  const path = url.pathname
  let tag = null
  let merges = false
  let issues = false
  let reviewNumber, page
  if (path !== graduationApiPath) {
    const parts = path.slice(graduationApiPath.length + 1).split('/')
    merges = parts.length === 2 && parts[1] === 'merges'
    issues = parts.length === 2 && parts[1] === 'issues'
    if (parts.length === 4 && parts[1] === 'merges' && parts[3] === 'reviews' && /^[1-9]\d*$/.test(parts[2])) {
      reviewNumber = Number(parts[2])
      if (!Number.isSafeInteger(reviewNumber)) return invalid('unknownReviewPage')
    } else if (parts.length !== 1 && !merges && !issues) return invalid('unknownRelease')
    if (issues || reviewNumber) {
      const value = url.searchParams.get('page') ?? '1'
      page = Number(value)
      if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(page)) {
        return invalid(issues ? 'unknownIssuePage' : 'unknownReviewPage')
      }
    }
    try {
      tag = decodeURIComponent(parts[0])
    } catch {
      return invalid('unknownRelease')
    }
    if (!isGraduationTag(tag)) return invalid('unknownRelease')
  }
  const repository = env.SOURCE_REPOSITORY || defaultRepository
  const route = tag === null ? graduationApiPath : graduationApiPath + '/' + encodeURIComponent(tag)
  const canonicalPath = reviewNumber ? `${route}/merges/${reviewNumber}/reviews` : issues ? route + '/issues' : merges ? route + '/merges' : route
  const key = graduationCacheKey(url, canonicalPath, repository, page)
  return cachedGraduationResponse(request, key, ctx, load)

  async function pending(data = {}, seconds = 5) {
    const extra = { 'Retry-After': String(seconds) }
    if (merges && data.records?.length && request.method === 'GET') {
      const progress = await releaseDigest(JSON.stringify(data.records))
      extra['X-Release-Progress'] = progress
      if (request.headers.get('If-Release-Progress') === progress) data = { unchanged: true }
    }
    return json({ status: 'pending', ...data }, 202, extra)
  }
  function prepare(operation) {
    if (env.DB && ctx && request.method === 'GET') ctx.waitUntil(withReleaseStorage(operation))
  }

  async function load() {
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
    if (tag === null) return json(catalog, 200, {}, 60)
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
    if (!merges && !reviewNumber && !issues && photo) {
      if (photo === saved && saved.needsRefresh) prepare(() => getGraduationPhoto(env, entry))
      return json({ status: photo.status, entry: photo.entry, snapshot: photo.snapshot }, 200, {}, photo.stale ? 0 : 60)
    }
    if ((merges || reviewNumber || issues) && env.DB && photo) {
      function load(cacheOnly) {
        const options = { photo, cacheOnly }
        if (issues) return getGraduationIssues(env, entry, page, options)
        if (reviewNumber) return getGraduationReviews(env, entry, reviewNumber, page, options)
        return getGraduationMerges(env, entry, options)
      }
      const result = await withReleaseStorage(() => load(true))
      if (result?.status === 'missing') return json({ error: issues ? 'unknownIssuePage' : 'unknownReviewPage' }, 404)
      if (result?.status === 'ready') {
        const { needsRefresh, ...body } = result
        if (needsRefresh) prepare(() => load(false))
        return json(body, 200, {}, needsRefresh || body.stale || photo.stale ? 0 : 60)
      }
      const retryAfter = result?.retryAfter || 5
      if (retryAfter <= 5 && !result?.active) prepare(() => load(false))
      return pending(merges ? { records: result?.records || [] } : {}, retryAfter)
    }
    const retryAfter = saved?.retryAfter || 5
    if (retryAfter <= 5 && !saved?.active) prepare(() => getGraduationPhoto(env, entry))
    return pending(merges ? { records: [] } : {}, retryAfter)
  }
}
