import assert from 'node:assert/strict'
import test from 'node:test'
import { siteNavigation, updateSiteNavigation } from '../src/site-navigation.js'

function links(options) {
  const markup = siteNavigation(options)
  return Object.fromEntries(Array.from(markup.matchAll(/data-destination="([^"]+)" href="([^"]+)"([^>]*)>.*?<span>([^<]*)<\/span><\/a>/g),
    ([, key, href, attrs, text]) => [key, { href: href.replaceAll('&amp;', '&'), text, current: attrs.includes('aria-current=') }]))
}

const destinations = {
  'release-plaza': {},
  'release-photo': { scene: 'photo' },
  'release-premiere': { scene: 'premiere' },
  'release-relay': { scene: 'relay' },
  'release-aquarium': { scene: 'aquarium' },
  reviews: { review: 'list' }
}

test('home navigation groups all five Release destinations under one disclosure', () => {
  const url = new URL('https://dify.example/community/index.html?release=old&scene=relay&utm_source=test#figure')
  const options = { language: 'zh-CN', current: 'studio' }
  const nav = links(options)
  const [primary, releaseMenu] = siteNavigation(options).split('<details class="release-navigation">')
  assert.deepEqual([...primary.matchAll(/data-destination="([^"]+)"/g)].map(match => match[1]), ['studio', 'plaza'])
  assert.match(releaseMenu, /<summary><span>版本<\/span><\/summary>/)
  assert.deepEqual(Object.keys(nav), ['studio', 'plaza', ...Object.keys(destinations)])
  assert.deepEqual([nav.studio.href, nav.plaza.href], ['#studio', '#plaza'])
  assert.deepEqual(Object.values(nav).filter(entry => entry.current).map(entry => entry.text), ['捏人'])
  for (const [key, params] of Object.entries(destinations)) {
    const target = new URL(nav[key].href, url)
    assert.equal(target.pathname, '/community/graduation.html')
    assert.deepEqual(Object.fromEntries(target.searchParams), { lang: 'zh-CN', ...params })
    assert.equal(target.hash, '')
  }
})

test('Release links retain the current version and reviews retain the underlying view', () => {
  const url = new URL('https://dify.example/community/graduation?lang=ja&scene=relay&review=14412')
  url.searchParams.set('release', '1.0.0+preview.1')
  const options = { language: 'ja', releaseUrl: url }
  const nav = links(options)
  assert.equal(new URL(nav.studio.href, url).href, 'https://dify.example/community/?lang=ja#studio')
  assert.ok(nav.reviews.current)
  assert.equal(nav.reviews.text, 'PR レビュー')
  for (const [key, params] of Object.entries(destinations)) {
    const target = new URL(nav[key].href, url)
    const expected = key === 'reviews' ? { ...params, scene: 'relay' } : params
    assert.equal(target.pathname, url.pathname)
    assert.deepEqual(Object.fromEntries(target.searchParams), { lang: 'ja', release: '1.0.0+preview.1', ...expected })
  }
  url.searchParams.delete('review')
  assert.ok(links(options)['release-relay'].current)
  url.searchParams.delete('scene')
  const legacy = links({ ...options, legacyPhoto: true })
  assert.ok(legacy['release-photo'].current)
  assert.equal(new URL(legacy.reviews.href, url).searchParams.get('scene'), 'photo')
})

test('public figure profiles link every Release destination to the canonical hub', () => {
  const hubUrl = new URL('https://dify.example/community/')
  const nav = links({ hubUrl, language: 'ja' })
  assert.equal(nav.plaza.href, 'https://dify.example/community/?lang=ja#plaza')
  for (const [key, params] of Object.entries(destinations)) {
    const target = new URL(nav[key].href)
    assert.equal(target.pathname, '/community/graduation.html')
    assert.deepEqual(Object.fromEntries(target.searchParams), { lang: 'ja', ...params })
  }
  for (const { href, current } of Object.values(nav)) {
    assert.ok(href.startsWith(hubUrl.href))
    assert.equal(current, false)
  }
})

test('switching locale updates menu links and text while retaining their icons', () => {
  const options = { language: 'en', current: 'studio' }
  const anchors = new Map()
  for (const key of Object.keys(links(options))) {
    const label = {}
    anchors.set(key, { label, querySelector() { return label }, setAttribute(name, value) { this[name] = value },
      removeAttribute(name) { delete this[name] } })
  }
  const summary = {}
  const nav = {
    setAttribute(name, value) { this[name] = value },
    querySelector(selector) {
      if (selector === '.release-navigation summary span') return summary
      return anchors.get(selector.match(/"([^"]+)"/)[1])
    }
  }
  updateSiteNavigation(nav, options)
  assert.equal(summary.textContent, 'Releases')
  assert.equal(anchors.get('studio')['aria-current'], 'location')
  updateSiteNavigation(nav, { ...options, current: 'plaza', language: 'zh-CN' })
  assert.equal(nav['aria-label'], '主导航')
  assert.equal(anchors.get('studio')['aria-current'], undefined)
  assert.equal(anchors.get('plaza')['aria-current'], 'location')
  assert.equal(summary.textContent, '版本')
  assert.equal(anchors.get('release-relay').label.textContent, '合影对比')
  assert.equal(anchors.get('release-relay').href, 'graduation.html?lang=zh-CN&scene=relay')
})
