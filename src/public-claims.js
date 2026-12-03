import { githubId, loginPattern } from './github.js'
import { normalizeFigure } from './selection.js'

export function indexClaims(entries = []) {
  const byLogin = new Map(), byId = new Map()
  for (const entry of entries) {
    byLogin.set(entry.login.toLowerCase(), entry)
    const id = githubId(entry.githubId)
    if (id) byId.set(id, entry)
  }
  return { byLogin, byId }
}

export function claimForMember(claims, { login, githubId: memberId }) {
  const id = githubId(memberId)
  const named = claims.byLogin.get(login?.toLowerCase())
  if (!id) return named?.figure
  return claims.byId.get(id)?.figure ?? (named?.githubId ? undefined : named?.figure)
}

export async function loadPublicClaims(url, signal = AbortSignal.timeout(15_000)) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Public roster unavailable')
  const entries = await response.json()
  if (!Array.isArray(entries)) throw new Error('Invalid public roster')
  return entries.filter(entry => typeof entry?.login === 'string' && loginPattern.test(entry.login) &&
    entry.figure && typeof entry.figure === 'object' && !Array.isArray(entry.figure))
    .map(({ login, figure, url, githubId: id }) => ({
      login, figure: normalizeFigure(figure), url, ...(githubId(id) && { githubId: githubId(id) })
    }))
}
