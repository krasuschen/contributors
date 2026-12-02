import { contributionIndex, contributorNumber, normalizeLogin } from './github.js'
import { privateHeaders, publisher } from './oauth.js'
import { readShareUrl } from './share.js'

export const imageWidth = 1200
export const imageHeight = 630
const maxImageBytes = 700 * 1024
const defaultRepository = 'langgenius/dify'
const reserved = new Set(['api', 'assets', 'www', 'mail', 'static', 'cdn', 'admin'])

export async function readIndex(env, url) {
  const response = await env.ASSETS.fetch(new Request(new URL('/data/contributions.json', url)))
  if (!response.ok) return null
  const index = contributionIndex(await response.json(), env.SOURCE_REPOSITORY || defaultRepository)
  return index?.complete === true ? index : null
}

function firstContribution(index, login) {
  const record = index && Object.hasOwn(index.contributors, login.toLowerCase()) && index.contributors[login.toLowerCase()]
  if (!record) return null
  const { kind, title, date, ref } = record
  return { kind, title, date, ref, number: contributorNumber(index, login), repository: index.repository }
}

async function imageBody(request) {
  if (request.headers.get('Content-Type') !== 'image/jpeg' || Number(request.headers.get('Content-Length')) > maxImageBytes || !request.body) return null
  const reader = request.body.getReader()
  const bytes = new Uint8Array(maxImageBytes)
  let length = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return bytes.slice(0, length)
      if (length + value.byteLength > bytes.length) {
        await reader.cancel()
        return null
      }
      bytes.set(value, length)
      length += value.byteLength
    }
  } finally {
    reader.releaseLock()
  }
}

function jpegDimensions(bytes) {
  if (!bytes || bytes.length < 128 || bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return false
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 2
  while (offset + 9 <= bytes.length && bytes[offset++] === 255) {
    while (bytes[offset] === 255) offset++
    const marker = bytes[offset++]
    if (offset + 7 >= bytes.length) return false
    const size = view.getUint16(offset)
    if (size < 2 || offset + size > bytes.length) return false
    if ([192, 193, 194].includes(marker)) {
      return size >= 8 && view.getUint16(offset + 3) === imageHeight && view.getUint16(offset + 5) === imageWidth
    }
    if (marker === 218) return false
    offset += size
  }
  return false
}

export function validSlug(slug) {
  return slug === slug.toLowerCase() && normalizeLogin(slug) === slug && slug.length > 0
}

export async function publishProfile(request, env, url) {
  const status = (error, status) => Response.json({ error }, { status, headers: privateHeaders })
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...privateHeaders, Allow: 'POST' } })
  if (request.headers.get('Origin') !== url.origin) return status('publishError', 403)
  const member = await publisher(request, env)
  if (!member) return status('signInRequired', 401)
  const hash = url.searchParams.get('draft') || ''
  const selection = hash.length <= 250 && readShareUrl(hash)
  if (!selection) return status('publishError', 400)
  const index = await readIndex(env, url)
  if (!index) return status('indexUnavailable', 503)
  const contribution = firstContribution(index, member.login)
  if (!contribution) return status('publishIneligible', 403)
  const image = await imageBody(request)
  if (!jpegDimensions(image)) return status('publishImageError', 400)
  const revision = crypto.randomUUID()
  const candidate = member.login.toLowerCase()
  const slug = reserved.has(candidate) || /^\d+$/.test(candidate) ? member.id : candidate
  const result = await env.DB.prepare(`INSERT INTO contributor_profiles (github_id, slug, login, figure, contribution, image, revision)
    VALUES (?, CASE WHEN EXISTS (SELECT 1 FROM contributor_profiles WHERE slug = ? AND github_id <> ?) THEN ? ELSE ? END, ?, ?, ?, ?, ?)
    ON CONFLICT(github_id) DO UPDATE SET login = excluded.login, figure = excluded.figure, contribution = excluded.contribution,
      image = excluded.image, revision = excluded.revision, updated_at = CURRENT_TIMESTAMP
    RETURNING slug, revision`)
    .bind(member.id, slug, member.id, member.id, slug, member.login, JSON.stringify(selection.figure), JSON.stringify(contribution), image.buffer, revision).first()
  return Response.json({ ...result, url: profileUrl(env, url.origin, result.slug, selection.language).href }, { headers: privateHeaders })
}

export function profileHost(env) {
  return env.PROFILE_SUBDOMAINS === 'true' && env.PROFILE_HOST ? env.PROFILE_HOST : ''
}

export function profileUrl(env, origin, slug, language = 'en') {
  const host = profileHost(env)
  const url = host ? new URL(`https://${slug}.${host}/`) : new URL(`/figures/${slug}`, origin)
  if (language !== 'en') url.searchParams.set('lang', language)
  return url
}

export async function publicProfile(env, url, slug) {
  const profile = await env.DB.prepare('SELECT slug, login, figure, contribution, revision, updated_at FROM contributor_profiles WHERE slug = ?').bind(slug).first()
  if (profile) return { ...profile, figure: JSON.parse(profile.figure), contribution: JSON.parse(profile.contribution) }
  const legacy = await env.DB.prepare('SELECT login, figure, published_at AS updated_at FROM public_claims WHERE login = ? AND NOT EXISTS (SELECT 1 FROM contributor_profiles WHERE login = public_claims.login OR slug = public_claims.login)')
    .bind(slug).first()
  if (!legacy) return null
  const contribution = firstContribution(await readIndex(env, url), legacy.login)
  return contribution && { ...legacy, slug: legacy.login.toLowerCase(), figure: JSON.parse(legacy.figure), contribution }
}

export async function publicImage(request, env, slug, revision) {
  const row = await env.DB.prepare('SELECT image FROM contributor_profiles WHERE slug = ? AND revision = ?').bind(slug, revision).first()
  if (!row) return new Response(null, { status: 404, headers: privateHeaders })
  return new Response(request.method === 'HEAD' ? null : new Uint8Array(row.image), { headers: {
    'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=86400'
  } })
}
