import { normalizeLogin } from './github.js'

export const plazaCapacity = 126

export function selectRoster(index) {
  const records = Object.entries(index.contributors)
    .filter(([key, { login, kind, ref }]) => typeof login === 'string' && normalizeLogin(login) === login && key === login.toLowerCase() && (
      kind === 'commit' ? /^[0-9a-f]{40}$/i.test(ref) : ['pull', 'issue'].includes(kind) && /^[1-9][0-9]*$/.test(ref)
    ))
    .sort(([a, first], [b, second]) => first.date.localeCompare(second.date) || a.localeCompare(b))
  const selected = records.length <= plazaCapacity ? records : Array.from({ length: plazaCapacity }, (_, i) =>
    records[Math.floor(i * (records.length - 1) / (plazaCapacity - 1))]
  )
  return selected.map(([, { login, kind, ref }]) => ({ login, kind, ref }))
}

export function seeded(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}
