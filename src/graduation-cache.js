export async function releaseDigest(body) {
  const bytes = new TextEncoder().encode(body)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('')
}

export function graduationCacheKey(url, path, repository, reviewPage) {
  const canonical = new URL(path, url.origin)
  canonical.searchParams.set('repository', repository)
  canonical.searchParams.set('release-cache', '1')
  if (reviewPage) canonical.searchParams.set('page', String(reviewPage))
  return new Request(canonical)
}

export async function cachedGraduationResponse(request, key, ctx, load) {
  const cache = ctx && globalThis.caches?.default
  let hit
  try {
    hit = await cache?.match(key)
  } catch {
    // The origin remains available when the local cache is unavailable.
  }
  if (hit) return publicResponse(hit, request, 'HIT')

  const { response, ttl } = await load()
  if (!ttl) return response
  if (!cache) return publicResponse(response, request, 'BYPASS')
  if (request.method === 'GET') ctx.waitUntil(cache.put(key, response.clone()).catch(() => {}))
  return publicResponse(response, request, 'MISS')
}

function publicResponse(response, request, outcome) {
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', 'public, max-age=0, must-revalidate')
  headers.set('Server-Timing', `release-cache;desc="${outcome}"`)
  const etag = headers.get('ETag')
  const matches = etag && request.headers.get('If-None-Match')?.split(',').some(value => {
    const tag = value.trim().replace(/^W\//, '')
    return tag === etag || tag === '*'
  })
  if (matches) return new Response(null, { status: 304, headers })
  return new Response(request.method === 'HEAD' ? null : response.body, { status: response.status, headers })
}
