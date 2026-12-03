import assert from 'node:assert/strict'
import test from 'node:test'
import { siteNavigation, updateSiteNavigation } from '../src/site-navigation.js'

function links(options) {
  const markup = siteNavigation(options)
  return Object.fromEntries(Array.from(markup.matchAll(/data-destination="([^"]+)" href="([^"]+)"([^>]*)>([^<]*)<\/a>/g),
    ([, key, href, attrs, text]) => [key, { href: href.replaceAll('&amp;', '&'), text, current: attrs.includes('aria-current=') }]))
}

test('home navigation links to each release experience under the deployment directory', () => {
  const url = new URL('https://dify.example/community/index.html?release=old&scene=relay&utm_source=test#figure')
  const options = { url, language: 'zh-CN', current: 'studio' }
  const nav = links(options)
  const [primary, releaseMenu] = siteNavigation(options).split('<details class="release-navigation">')
  assert.deepEqual([...primary.matchAll(/data-destination="([^"]+)"/g)].map(match => match[1]), ['studio', 'plaza'])
  assert.match(releaseMenu, /<summary>版本<\/summary>/)
  assert.deepEqual([...releaseMenu.matchAll(/data-destination="([^"]+)"/g)].map(match => match[1]), ['roam', 'photo', 'premiere', 'relay', 'reviews'])
  assert.deepEqual(Object.keys(nav), ['studio', 'plaza', 'roam', 'photo', 'premiere', 'relay', 'reviews'])
  assert.deepEqual([nav.studio.href, nav.plaza.href], ['#studio', '#plaza'])
  assert.deepEqual(Object.values(nav).filter(entry => entry.current).map(entry => entry.text), ['捏人'])
  for (const [key, scene] of Object.entries({ roam: 'plaza', photo: 'photo', premiere: 'premiere', relay: 'relay' })) {
    const target = new URL(nav[key].href, url)
    assert.equal(target.pathname, '/community/graduation.html')
    assert.deepEqual(Object.fromEntries(target.searchParams), { lang: 'zh-CN', scene })
    assert.equal(target.hash, '')
  }
  assert.deepEqual(Object.fromEntries(new URL(nav.reviews.href, url).searchParams), { lang: 'zh-CN', review: 'list' })
})

test('release links preserve a pinned release and roundtable context without leaking the selected PR', () => {
  const url = new URL('https://dify.example/community/graduation.html?lang=en&scene=relay&review=14412')
  url.searchParams.set('release', 'v1/preview&A')
  const nav = links({ url, language: 'ja', releasePage: true, current: 'reviews' })
  assert.equal(new URL(nav.studio.href, url).href, 'https://dify.example/community/?lang=ja#studio')
  for (const key of ['roam', 'photo', 'premiere', 'relay', 'reviews']) {
    const params = new URL(nav[key].href, url).searchParams
    assert.equal(params.get('release'), 'v1/preview&A')
    assert.equal(params.get('lang'), 'ja')
    assert.equal(params.get('review'), key === 'reviews' ? 'list' : null)
  }
  assert.equal(new URL(nav.reviews.href, url).searchParams.get('scene'), 'relay')
  assert.ok(nav.reviews.current)
  assert.equal(nav.reviews.text, 'PR レビュー円卓')
  assert.match(siteNavigation({ url, language: 'ja', releasePage: true }), /&amp;release=v1%2Fpreview%26A/)
  url.pathname = '/community/graduation'
  assert.equal(new URL(nav.premiere.href, url).pathname, '/community/graduation')
  url.search = '?scene=invalid&review=99'
  const follow = links({ url, language: 'en', releasePage: true })
  assert.deepEqual(Object.fromEntries(new URL(follow.reviews.href, url).searchParams), { lang: 'en', review: 'list' })
  const photo = links({ url, language: 'en', releasePage: true, current: 'photo' })
  assert.equal(new URL(photo.reviews.href, url).searchParams.get('scene'), 'photo')
})

test('public figure profiles use the canonical hub for every link', () => {
  const url = new URL('https://octocat.dify.example/?lang=ja&scene=premiere')
  const hubUrl = new URL('https://dify.example/community/')
  const nav = links({ url, hubUrl, language: 'ja' })
  assert.equal(nav.plaza.href, 'https://dify.example/community/?lang=ja#plaza')
  for (const { href, current } of Object.values(nav)) {
    assert.ok(href.startsWith(hubUrl.href))
    assert.equal(current, false)
    assert.equal(new URL(href).searchParams.get('lang'), 'ja')
  }
})

test('an in-place switch refreshes labels, hrefs and current location on the original anchors', () => {
  const url = new URL('https://dify.example/graduation.html?scene=premiere&release=1.0.0')
  const options = { url, language: 'en', current: 'premiere', releasePage: true }
  const anchors = new Map()
  for (const key of Object.keys(links(options))) {
    anchors.set(key, { setAttribute(name, value) { this[name] = value }, removeAttribute(name) { delete this[name] } })
  }
  const summary = {}
  const nav = {
    setAttribute(name, value) { this[name] = value },
    querySelector(selector) {
      if (selector === '.release-navigation summary') return summary
      return anchors.get(selector.match(/"([^"]+)"/)[1])
    }
  }
  updateSiteNavigation(nav, options)
  assert.equal(summary.textContent, 'Releases')
  assert.equal(anchors.get('premiere')['aria-current'], 'location')
  url.searchParams.delete('release')
  updateSiteNavigation(nav, { ...options, current: 'reviews', language: 'zh-CN' })
  assert.equal(nav['aria-label'], '主导航')
  assert.equal(summary.textContent, '版本')
  assert.equal(anchors.get('premiere')['aria-current'], undefined)
  assert.equal(anchors.get('reviews')['aria-current'], 'location')
  assert.equal(anchors.get('reviews').textContent, 'PR 评审圆桌')
  assert.equal(anchors.get('reviews').href, '?lang=zh-CN&scene=premiere&review=list')
})
