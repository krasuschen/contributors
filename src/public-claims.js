import { loginPattern } from './github.js'
import { normalizeFigure } from './selection.js'

export async function loadPublicClaims(url, signal = AbortSignal.timeout(15_000)) {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('Public roster unavailable')
  const entries = await response.json()
  if (!Array.isArray(entries)) throw new Error('Invalid public roster')
  return entries.filter(entry => typeof entry?.login === 'string' && loginPattern.test(entry.login) &&
    entry.figure && typeof entry.figure === 'object' && !Array.isArray(entry.figure))
    .map(({ login, figure, url }) => ({ login, figure: normalizeFigure(figure), url }))
}
