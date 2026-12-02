import { counts, fields, legacyFields, normalizeFigure, overrideColorFields, palettes } from './selection.js'
import { normalizeLogin } from './github.js'

const versions = { 1: legacyFields, 2: fields }
export const languages = ['en', 'zh-CN', 'ja']

export function makeShareUrl(origin, figure, login, language) {
  const url = new URL(origin)
  url.search = ''
  const selection = normalizeFigure(figure)
  const revision = overrideColorFields.some(key => selection[key]) ? '2' : '1'
  const params = new URLSearchParams({
    figure: revision + versions[revision].map(key => selection[key].toString(36)).join(''),
    lang: language
  })
  if (login) params.set('by', login)
  url.hash = params.toString()
  return url
}

export function readShareUrl(hash) {
  const query = new URLSearchParams(hash.replace(/^#/, ''))
  const encoded = query.get('figure') || ''
  const keys = versions[encoded[0]]
  if (!keys || encoded.length !== keys.length + 1 || !/^[0-9a-z]+$/.test(encoded)) return null
  const figure = Object.fromEntries(keys.map((key, index) => [key, Number.parseInt(encoded[index + 1], 36)]))
  if (keys.some(key => figure[key] >= (counts[key] || palettes[key].length))) return null
  const language = query.get('lang')
  return {
    figure: normalizeFigure(figure),
    login: normalizeLogin(query.get('by') || ''),
    language: languages.includes(language) ? language : 'en'
  }
}

export function xIntent(text, link) {
  return `https://twitter.com/intent/tweet?${new URLSearchParams({ text, url: link.toString() })}`
}

export function saveFile(blob, name) {
  const resource = URL.createObjectURL(blob)
  const link = Object.assign(document.createElement('a'), { href: resource, download: name })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(resource), 2000)
}
