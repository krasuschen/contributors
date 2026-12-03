import { launchCampaign, launchSources, milestones } from './launch.js'
import { graduationApi, graduationApiPath } from './graduation-api.js'
import { getGraduationCatalog } from './graduation-catalog.js'
import { githubAuth } from './oauth.js'
import { profilePage } from './profile-pages.js'
import { profileHost, profileUrl, publishProfile } from './profiles.js'
import { recoveryPage } from './recovery-page.js'

const maxEventBytes = 512
const knownMilestones = Object.values(milestones).reduce((mask, value) => mask | value, 0)
const visitPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const noStore = { 'Cache-Control': 'no-store' }
function contentSecurityPolicy(url, env) {
  const host = profileHost(env)
  const hub = host && url.hostname.endsWith(`.${host}`) ? ` https://${host}` : ''
  return [
    "default-src 'self'",
    `script-src 'self'${hub}`,
    `style-src 'self'${hub}`,
    "style-src-attr 'unsafe-inline'",
    `img-src 'self' data: blob:${hub}`,
    "worker-src 'self'",
    `connect-src 'self'${hub}`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'"
  ].join('; ')
}

function mediaType(message) {
  return message.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase()
}

function secureResponse(response, url, env) {
  const secured = new Response(response.body, response)
  secured.headers.set('X-Content-Type-Options', 'nosniff')
  if (mediaType(secured) === 'text/html') {
    secured.headers.set('Content-Security-Policy', contentSecurityPolicy(url, env))
    secured.headers.set('X-Frame-Options', 'DENY')
    secured.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    if (!secured.headers.has('Referrer-Policy')) secured.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  }
  return secured
}

async function eventPayload(request) {
  if (!request.body || Number(request.headers.get('content-length')) > maxEventBytes) return null
  const reader = request.body.getReader()
  const buffer = new Uint8Array(maxEventBytes)
  let length = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return JSON.parse(new TextDecoder().decode(buffer.subarray(0, length)))
      if (length + value.byteLength > buffer.length) {
        await reader.cancel()
        return null
      }
      buffer.set(value, length)
      length += value.byteLength
    }
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

async function launchEvent(request, env, url) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...noStore, Allow: 'POST' } })
  if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403, headers: noStore })
  if (request.headers.get('Sec-GPC') === '1') return new Response(null, { status: 204, headers: noStore })
  if (mediaType(request) !== 'application/json') return new Response(null, { status: 415, headers: noStore })
  const payload = await eventPayload(request)
  const { visit, source, campaign, language, progress } = payload || {}
  if (!payload || Object.keys(payload).length !== 5 || typeof visit !== 'string' || !visitPattern.test(visit) || !launchSources.includes(source) || !['en', 'zh-CN', 'ja'].includes(language) ||
      (campaign !== '' && campaign !== launchCampaign) ||
      !Number.isInteger(progress) || progress < 1 || progress > knownMilestones) {
    return new Response(null, { status: 400, headers: noStore })
  }
  try {
    const key = request.headers.get('CF-Connecting-IP') || 'unidentified'
    const { success } = await env.LAUNCH_EVENT_LIMIT.limit({ key })
    if (!success) return new Response(null, { status: 429, headers: { ...noStore, 'Retry-After': '60' } })
    await env.DB.prepare(`INSERT INTO launch_visits (visit, source, campaign, language, progress) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(visit) DO UPDATE SET progress = launch_visits.progress | excluded.progress
      WHERE (launch_visits.progress | excluded.progress) <> launch_visits.progress`)
      .bind(visit, source, campaign, language, progress).run()
    return new Response(null, { status: 204, headers: noStore })
  } catch (error) {
    console.error({ event: 'launch_metrics_unavailable', message: error.message })
    return new Response(null, { status: 503, headers: noStore })
  }
}

async function claims(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' }
  try {
    if (request.method === 'HEAD') return new Response(null, { headers })
    const { results } = await env.DB.prepare(`SELECT login, github_id, figure, slug, updated_at AS published_at FROM contributor_profiles
      UNION ALL SELECT login, NULL AS github_id, figure, NULL AS slug, published_at FROM public_claims
      WHERE NOT EXISTS (SELECT 1 FROM contributor_profiles WHERE login = public_claims.login OR slug = public_claims.login)
      ORDER BY published_at DESC, login`).all()
    const origin = new URL(request.url).origin
    const entries = results.map(({ login, github_id, figure, slug }) => ({
      login, figure: JSON.parse(figure),
      ...(github_id && { githubId: github_id }),
      ...(slug && { url: profileUrl(env, origin, slug).href })
    }))
    return Response.json(entries, { headers })
  } catch (error) {
    console.error({ event: 'claims_unavailable', message: error.message })
    return Response.json({ error: 'claims_unavailable' }, { status: 503, headers: noStore })
  }
}

function isPageNavigation(request, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false
  if (/^\/(?:api|assets|brand|data|models)(?:\/|$)/.test(url.pathname) || /\.(?!html?$)[^/]+$/i.test(url.pathname)) return false
  return request.headers.get('Sec-Fetch-Dest') === 'document' || Boolean(request.headers.get('Accept')?.includes('text/html'))
}

async function asset(request, env, url) {
  const response = await env.ASSETS.fetch(request)
  if (response.status === 404 && isPageNavigation(request, url)) return recoveryPage(request, url)
  if (url.pathname !== '/' || request.method !== 'GET' || !response.ok || mediaType(response) !== 'text/html') return response
  const image = new URL('/brand/share-preview.jpg', url).href
  return new HTMLRewriter()
    .on('meta[property="og:url"]', { element: element => element.setAttribute('content', new URL('/', url).href) })
    .on('link[rel="canonical"]', { element: element => element.setAttribute('href', new URL('/', url).href) })
    .on('meta[property="og:image"], meta[name="twitter:image"]', { element: element => element.setAttribute('content', image) })
    .transform(response)
}

async function releasePhotoAsset(request, env, pathname) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  const manifest = pathname === '/data/release-photos.json'
  const pinned = /-[a-f0-9]{40}-[a-f0-9]{40}\.json$/.test(pathname)
  if (env.DB && (manifest || pinned)) {
    try {
      const row = await env.DB.prepare(`SELECT body FROM graduation_photo_assets
        WHERE repository = ? AND path = ? AND generation IS NOT NULL`)
        .bind(env.SOURCE_REPOSITORY || 'langgenius/dify', pathname.slice(1)).first()
      if (row) {
        return new Response(request.method === 'HEAD' ? null : row.body, {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': pinned ? 'public, max-age=31536000, immutable' : 'no-cache'
          }
        })
      }
    } catch (error) {
      console.error({ event: 'graduation_read_unavailable', message: error.message })
    }
  }
  // Use only the requested file. A manifest from before a retag may still be
  // open in a browser, and its SHA-qualified URL refers to that exact snapshot.
  return env.ASSETS.fetch(request)
}

async function route(request, env, url, ctx) {
  const profile = await profilePage(request, env, url)
  if (profile) return profile
  if (url.pathname === '/api/claims') return claims(request, env)
  if (url.pathname === '/api/launch-events') return launchEvent(request, env, url)
  if (url.pathname === '/api/profiles') return publishProfile(request, env, url)
  if (url.pathname.startsWith('/api/github/')) return githubAuth(request, env, url)
  if (url.pathname === graduationApiPath || url.pathname.startsWith(graduationApiPath + '/')) {
    return graduationApi(request, env, ctx)
  }
  if (url.pathname.startsWith('/api/')) return new Response(null, { status: 404 })
  if (url.pathname === '/data/release-photos.json' || /^\/data\/release-photo-[^/]+\.json$/.test(url.pathname)) {
    return releasePhotoAsset(request, env, url.pathname)
  }
  return asset(request, env, url)
}

export default {
  async scheduled(_controller, env) {
    if (!env.DB) return
    await getGraduationCatalog(env, { refresh: true })
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url)
    try {
      return secureResponse(await route(request, env, url, ctx), url, env)
    } catch (error) {
      console.error({ event: 'plaza_request_failed', message: error.message })
      const host = profileHost(env)
      const origin = host && url.hostname.endsWith('.' + host) ? new URL('https://' + host).origin : url.origin
      const response = isPageNavigation(request, url) ? recoveryPage(request, url, { origin, kind: 'unavailable' })
        : Response.json({ error: 'publishingUnavailable' }, { status: 503, headers: noStore })
      return secureResponse(response, url, env)
    }
  }
}
