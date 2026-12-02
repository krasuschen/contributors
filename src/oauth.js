import { normalizeLogin } from './github.js'
import { makeShareUrl, readShareUrl } from './share.js'

const flowName = '__Host-dify_flow'
const sessionName = '__Host-dify_publisher'
const flowSeconds = 600
const sessionSeconds = 1800
const encoder = new TextEncoder()
const decoder = new TextDecoder()
export const privateHeaders = { 'Cache-Control': 'no-store' }

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function decode(value) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), byte => byte.charCodeAt(0))
}

function cookie(name, value, seconds) {
  return `${name}=${value}; Max-Age=${seconds}; Path=/; Secure; HttpOnly; SameSite=Lax`
}

function cookieValue(request, name) {
  return request.headers.get('Cookie')?.split(/;\s*/).find(item => item.startsWith(`${name}=`))?.slice(name.length + 1) || ''
}

function key(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
}

async function seal(name, value, seconds, secret) {
  const payload = encode(encoder.encode(JSON.stringify({ ...value, expires: Date.now() + seconds * 1000 })))
  const signature = await crypto.subtle.sign('HMAC', await key(secret), encoder.encode(`${name}.${payload}`))
  return cookie(name, `${payload}.${encode(new Uint8Array(signature))}`, seconds)
}

async function unseal(request, name, secret) {
  const raw = cookieValue(request, name)
  if (!raw || raw.length > 2500 || !/^[\w-]+\.[\w-]+$/.test(raw)) return null
  const [payload, signature] = raw.split('.')
  try {
    if (!await crypto.subtle.verify('HMAC', await key(secret), decode(signature), encoder.encode(`${name}.${payload}`))) return null
    const value = JSON.parse(decoder.decode(decode(payload)))
    return value.expires > Date.now() ? value : null
  } catch {
    return null
  }
}

export function oauthAvailable(env) {
  return Boolean(env.GITHUB_OAUTH_CLIENT_ID && env.GITHUB_OAUTH_CLIENT_SECRET)
}

export async function publisher(request, env) {
  if (!oauthAvailable(env)) return null
  const member = await unseal(request, sessionName, env.GITHUB_OAUTH_CLIENT_SECRET)
  return member && { id: member.id, login: member.login }
}

function redirect(url, ...cookies) {
  const headers = new Headers({ ...privateHeaders, Location: url.href, 'Referrer-Policy': 'no-referrer' })
  for (const value of cookies) headers.append('Set-Cookie', value)
  return new Response(null, { status: 303, headers })
}

export async function githubAuth(request, env, url) {
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...privateHeaders, Allow: 'GET' } })
  if (url.pathname === '/api/github/session') {
    return Response.json({ available: oauthAvailable(env), member: await publisher(request, env) }, { headers: privateHeaders })
  }
  if (!oauthAvailable(env)) return Response.json({ error: 'publishingUnavailable' }, { status: 503, headers: privateHeaders })
  const { GITHUB_OAUTH_CLIENT_ID: clientId, GITHUB_OAUTH_CLIENT_SECRET: secret } = env
  const callback = new URL('/api/github/callback', url.origin).href
  if (url.pathname === '/api/github/start') {
    const state = encode(crypto.getRandomValues(new Uint8Array(32)))
    const verifier = encode(crypto.getRandomValues(new Uint8Array(32)))
    const challenge = encode(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier))))
    const draft = readShareUrl((url.searchParams.get('draft') || '').slice(0, 250))
    const target = new URL('https://github.com/login/oauth/authorize')
    target.search = new URLSearchParams({ client_id: clientId, redirect_uri: callback, state, code_challenge: challenge, code_challenge_method: 'S256' })
    return redirect(target, await seal(flowName, { state, verifier, draft }, flowSeconds, secret))
  }
  if (url.pathname !== '/api/github/callback') return new Response(null, { status: 404, headers: privateHeaders })

  const flow = await unseal(request, flowName, secret)
  const clear = cookie(flowName, '', 0)
  const target = flow?.draft ? makeShareUrl(url.origin, flow.draft.figure, null, flow.draft.language) : new URL('/', url.origin)
  const code = url.searchParams.get('code')
  if (flow && code && url.searchParams.get('state') === flow.state) {
    try {
      const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST', headers: { Accept: 'application/json' },
        body: new URLSearchParams({ client_id: clientId, client_secret: secret, code, redirect_uri: callback, code_verifier: flow.verifier }),
        signal: AbortSignal.timeout(10000)
      })
      const token = tokenResponse.ok && (await tokenResponse.json()).access_token
      if (typeof token === 'string' && token) {
        const response = await fetch('https://api.github.com/user', {
          headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'User-Agent': 'Dify Contributor Plaza' },
          signal: AbortSignal.timeout(10000)
        })
        const user = response.ok && await response.json()
        if (user?.type === 'User' && Number.isSafeInteger(user.id) && user.id > 0 && typeof user.login === 'string' && normalizeLogin(user.login) === user.login) {
          target.searchParams.set('publish', 'ready')
          return redirect(target, clear, await seal(sessionName, { id: String(user.id), login: user.login }, sessionSeconds, secret))
        }
      }
    } catch {
      target.searchParams.set('publish', 'error')
      return redirect(target, clear)
    }
  }
  target.searchParams.set('publish', 'error')
  return redirect(target, clear)
}
