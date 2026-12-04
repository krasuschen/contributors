import { messages } from './locale.js'
import { icon } from './icons.js'
import { sceneMessages } from './graduation-scene-messages.js'
import { releaseScene, setReleaseDestination } from './graduation-navigation.js'
import { linkedReviewNumber } from './graduation-roundtable-data.js'

function navigation({ language, releaseUrl, legacyPhoto, hubUrl, current }) {
  const lang = Object.hasOwn(messages, language) ? language : 'en'
  const site = messages[lang], copy = sceneMessages[lang]
  const languageQuery = new URLSearchParams({ lang })
  const home = releaseUrl || hubUrl ? './?' + languageQuery : ''
  const url = releaseUrl && new URL(releaseUrl)
  const scene = url ? releaseScene(url.searchParams, legacyPhoto) : 'plaza'
  const tag = url?.searchParams.get('release')
  const demo = import.meta.env?.DEV ? url?.searchParams.get('demo') ?? null : null
  if (url) current = url.searchParams.get('review') === 'list' || linkedReviewNumber(url) ? 'reviews' : `release-${scene}`

  function link(key, text, href, glyph) {
    return { key, text, href: hubUrl ? new URL(href, hubUrl).href : href, glyph }
  }
  function releaseLink(destination, text, glyph) {
    const query = new URLSearchParams(languageQuery)
    if (tag) query.set('release', tag)
    setReleaseDestination(query, destination === 'reviews' ? scene : destination)
    if (destination === 'reviews') setReleaseDestination(query, destination)
    if (demo !== null) query.set('demo', demo)
    const href = (url ? '' : 'graduation.html') + '?' + query
    return link(destination === 'reviews' ? destination : `release-${destination}`, text, href, glyph)
  }
  return {
    label: site.nav,
    releaseLabel: site.releasesNav,
    current,
    primary: [
      link('studio', site.studioNav, home + '#studio'),
      link('plaza', site.plazaNav, home + '#plaza')
    ],
    releases: [
      releaseLink('plaza', copy.roam, 'house'),
      releaseLink('photo', copy.classPhoto, 'image'),
      releaseLink('premiere', copy.timeline, 'history'),
      releaseLink('relay', copy.comparePhotos, 'compare'),
      releaseLink('aquarium', copy.aquarium, 'waves'),
      releaseLink('reviews', copy.reviews, 'pull')
    ]
  }
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const html = value => value.replace(/[&<>"']/g, character => entities[character])

export function siteNavigation(options) {
  const { label, releaseLabel, current, primary, releases } = navigation(options)
  const anchor = ({ key, text, href, glyph }) =>
    `<a data-destination="${key}" href="${html(href)}"${key === current ? ' aria-current="location"' : ''}>${glyph ? icon(glyph, 17) : ''}<span>${html(text)}</span></a>`
  return `<nav data-site-nav aria-label="${html(label)}">
    ${primary.map(anchor).join('')}
    <details class="release-navigation">
      <summary><span>${html(releaseLabel)}</span></summary>
      <div class="release-navigation-links">${releases.map(anchor).join('')}</div>
    </details>
  </nav>`
}

export function updateSiteNavigation(nav, options) {
  const { label, releaseLabel, current, primary, releases } = navigation(options)
  nav.setAttribute('aria-label', label)
  nav.querySelector('.release-navigation summary span').textContent = releaseLabel
  for (const { key, text, href } of [...primary, ...releases]) {
    const anchor = nav.querySelector(`[data-destination="${key}"]`)
    anchor.querySelector('span').textContent = text
    anchor.setAttribute('href', href)
    if (key === current) anchor.setAttribute('aria-current', 'location')
    else anchor.removeAttribute('aria-current')
  }
}
