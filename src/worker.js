import { launchCampaign, launchSources, milestones } from './launch.js'

const maxEventBytes = 512
const knownMilestones = Object.values(milestones).reduce((mask, value) => mask | value, 0)
const visitPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const noStore = { 'Cache-Control': 'no-store' }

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
  const payload = await eventPayload(request)
  const { visit, source, campaign, language, progress } = payload || {}
  if (!payload || Object.keys(payload).length !== 5 || typeof visit !== 'string' || !visitPattern.test(visit) || !launchSources.includes(source) || !['en', 'zh-CN', 'ja'].includes(language) ||
      (campaign !== '' && campaign !== launchCampaign) ||
      !Number.isInteger(progress) || progress < 1 || progress > knownMilestones) {
    return new Response(null, { status: 400, headers: noStore })
  }
  try {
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

async function readClaims(db) {
  const { results } = await db.prepare('SELECT login, figure FROM public_claims ORDER BY published_at DESC, login').all()
  return results.map(({ login, figure }) => ({ login, figure: JSON.parse(figure) }))
}

async function roster(request, env, includeIndex) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60' }
  try {
    if (request.method === 'HEAD') return new Response(null, { headers })
    if (!includeIndex) return Response.json(await readClaims(env.DB), { headers })
    const [claims, index] = await Promise.all([
      readClaims(env.DB),
      env.DB.prepare('SELECT snapshot_at, contributors FROM plaza_roster WHERE id = 1').first()
    ])
    if (!index) return Response.json({ error: 'plaza_unavailable' }, { status: 503, headers: noStore })
    return Response.json({ claims, snapshotAt: index.snapshot_at, contributors: JSON.parse(index.contributors) }, { headers })
  } catch (error) {
    const event = includeIndex ? 'plaza_unavailable' : 'claims_unavailable'
    console.error({ event, message: error.message })
    return Response.json({ error: event }, { status: 503, headers: noStore })
  }
}

async function asset(request, env, url) {
  const response = await env.ASSETS.fetch(request)
  if (url.pathname !== '/' || request.method !== 'GET' || !response.ok || !response.headers.get('Content-Type')?.startsWith('text/html')) return response
  const image = new URL('/brand/share-preview.jpg', url).href
  return new HTMLRewriter()
    .on('meta[property="og:url"]', { element: element => element.setAttribute('content', new URL('/', url).href) })
    .on('meta[property="og:image"], meta[name="twitter:image"]', { element: element => element.setAttribute('content', image) })
    .transform(response)
}

export default {
  fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/plaza' || url.pathname === '/api/claims') return roster(request, env, url.pathname === '/api/plaza')
    if (url.pathname === '/api/launch-events') return launchEvent(request, env, url)
    if (url.pathname.startsWith('/api/')) return new Response(null, { status: 404 })
    return asset(request, env, url)
  }
}
