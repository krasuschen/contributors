import { messages } from './locale.js'
import { sceneMessages } from './graduation-scene-messages.js'

const scenes = ['plaza', 'photo', 'premiere', 'relay']
const labels = {
  en: { releases: 'Releases', roam: 'Free roam', reviews: 'PR review roundtable' },
  'zh-CN': { releases: '版本', roam: '自由广场', reviews: 'PR 评审圆桌' },
  ja: { releases: 'リリース', roam: '自由広場', reviews: 'PR レビュー円卓' }
}

function navigation({ language, url, releasePage = false, hubUrl, current }) {
  const lang = Object.hasOwn(labels, language) ? language : 'en'
  const site = messages[lang], scene = sceneMessages[lang]
  const query = new URL(url).searchParams
  const tag = releasePage && query.get('release')
  const underlyingScene = [query.get('scene'), current].find(key => scenes.includes(key))
  const home = releasePage || hubUrl ? './?lang=' + lang : ''

  function releaseLink(destination, reviews = false) {
    const params = new URLSearchParams({ lang })
    if (tag) params.set('release', tag)
    if (destination) params.set('scene', destination)
    if (reviews) params.set('review', 'list')
    return (releasePage ? '?' : 'graduation.html?') + params
  }

  const links = [
    ['studio', site.studioNav, home + '#studio'],
    ['plaza', site.plazaNav, home + '#plaza'],
    ['roam', labels[lang].roam, releaseLink('plaza')],
    ['photo', site.classPhoto, releaseLink('photo')],
    ['premiere', scene.premiere, releaseLink('premiere')],
    ['relay', scene.relay, releaseLink('relay')],
    ['reviews', labels[lang].reviews, releaseLink(releasePage ? underlyingScene : null, true)]
  ]
  return {
    label: site.nav,
    releases: labels[lang].releases,
    links: links.map(([key, text, href]) => ({ key, text, href: hubUrl ? new URL(href, hubUrl).href : href }))
  }
}

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const html = value => value.replace(/[&<>"']/g, character => entities[character])

export function siteNavigation(options) {
  const { label, releases, links } = navigation(options)
  const anchor = ({ key, text, href }) =>
    `<a data-destination="${key}" href="${html(href)}"${key === options.current ? ' aria-current="location"' : ''}>${html(text)}</a>`
  const [studio, plaza, ...releaseLinks] = links
  return `<nav data-site-nav aria-label="${html(label)}">
    ${anchor(studio)}${anchor(plaza)}
    <details class="release-navigation">
      <summary>${html(releases)}</summary>
      <div class="release-navigation-links">${releaseLinks.map(anchor).join('')}</div>
    </details>
  </nav>`
}

export function updateSiteNavigation(nav, options) {
  const { label, releases, links } = navigation(options)
  nav.setAttribute('aria-label', label)
  nav.querySelector('.release-navigation summary').textContent = releases
  for (const { key, text, href } of links) {
    const anchor = nav.querySelector(`[data-destination="${key}"]`)
    anchor.textContent = text
    anchor.setAttribute('href', href)
    if (key === options.current) anchor.setAttribute('aria-current', 'location')
    else anchor.removeAttribute('aria-current')
  }
}
