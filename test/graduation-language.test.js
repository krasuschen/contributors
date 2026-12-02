import assert from 'node:assert/strict'
import test from 'node:test'
import { pageLanguage, rememberLanguage } from '../src/language-picker.js'
import { houseMessages } from '../src/graduation-house-messages.js'
import { graduationReleaseMessages } from '../src/graduation-release-messages.js'
import { sceneMessages } from '../src/graduation-scene-messages.js'
import { languages } from '../src/share.js'

test('a release link takes precedence over the saved site language and works without storage', t => {
  const link = new URL('https://plaza.example/graduation.html?release=1.0.0')
  const values = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => values.get(key),
    setItem: (key, value) => values.set(key, value)
  } })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  assert.equal(pageLanguage(link, 'zh-CN'), 'zh-CN')
  rememberLanguage('ja')
  assert.equal(pageLanguage(link, 'zh-CN'), 'ja')
  link.searchParams.set('lang', 'en')
  assert.equal(pageLanguage(link, 'zh-CN'), 'en')
  link.searchParams.set('lang', 'unsupported')
  assert.equal(pageLanguage(link, 'zh-CN'), 'ja')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Storage disabled') } })
  assert.equal(pageLanguage(link, 'zh-CN'), 'zh-CN')
  assert.doesNotThrow(() => rememberLanguage('en'))
})

test('each site language covers the release roster, cottage and exported photo', () => {
  const keys = object => Object.keys(object).sort()
  for (const language of languages) {
    const release = graduationReleaseMessages(language)
    const house = houseMessages[language]
    const scene = sceneMessages[language]
    assert.deepEqual(keys(release), keys(graduationReleaseMessages('en')))
    assert.deepEqual(keys(house), keys(houseMessages.en))
    assert.deepEqual(keys(scene), keys(sceneMessages.en))
    assert.match(release.memberLabel('octocat', 1, 3, true), /@octocat/)
    assert.match(house.release('v1.0.0'), /v1\.0\.0/)
    assert.match(scene.photoTitle('1.0.0'), /1\.0\.0/)
  }
  assert.equal(sceneMessages.en.totals(1, 2), '1 author   /   2 commits')
  assert.equal(houseMessages.en.total(1), '1 merged pull request')
})
