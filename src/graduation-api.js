import { getGraduationCatalog } from './graduation-catalog.js'
import { getGraduationPhoto } from './graduation-history.js'
import { getGraduationMerges } from './graduation-merges.js'
import { getGraduationReviews } from './graduation-reviews.js'
import { isGraduationTag } from './graduation-releases.js'

export const graduationApiPath = '/api/graduation/releases'

export async function graduationApi(request, env) {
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
  try {
    const catalog = await getGraduationCatalog(env)
    if (tag === null) return json(catalog)
    const entry = catalog.releases.find(release => release.tag === tag)
    if (!entry) return json({ error: 'unknownRelease' }, 404)
    let result
    if (reviewNumber) result = await getGraduationReviews(env, entry, reviewNumber, page)
    else if (merges) result = await getGraduationMerges(env, entry)
    else result = await getGraduationPhoto(env, entry)
    if (result.status === 'missing') return json({ error: 'unknownReviewPage' }, 404)
    return result.status === 'pending'
      ? json(result, 202, { 'Retry-After': String(result.retryAfter || 2) })
      : json(result)
  } catch (error) {
    console.error({ event: 'graduation_unavailable', message: error.message })
    const extra = error.retryAfter ? { 'Retry-After': String(error.retryAfter) } : {}
    return json({ error: 'graduationUnavailable' }, 503, extra)
  }
}
