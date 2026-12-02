import assert from 'node:assert/strict'
import test from 'node:test'
import { createClaimedAtlas, createGraduationAtlas, drawPortrait } from '../src/graduation-atlas.js'
import { spriteIndex } from '../src/graduation-stage.js'
import { indexClaims } from '../src/public-claims.js'
import { initial, palettes } from '../src/selection.js'

function canvas() {
  const element = {}
  const context = {
    canvas: element, colors: new Set(), clearRect() {}, save() {}, restore() {}, translate() {},
    beginPath() {}, ellipse() {}, fill() { this.colors.add(this.fillStyle) },
    drawImage(...args) { this.lastImage = args }
  }
  element.getContext = () => context
  return element
}

test('published figures replace only their owners in a release and also supply the portrait', async t => {
  // No WebGL available: exercise the actual canvas fallback and its published colors.
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: canvas } })
  t.after(() => previous ? Object.defineProperty(globalThis, 'document', previous) : delete globalThis.document)
  const fallback = await createGraduationAtlas('/')
  assert.equal(fallback.simplified, true)
  assert.equal(fallback.spriteFor('Member', 1).tile, spriteIndex('Member'))
  const custom = { ...initial, outfit: 4, armColor: 3, eyeColor: 8 }
  const claims = indexClaims([{ login: 'member', figure: custom }, { login: 'twin', figure: { ...custom } }, { login: 'absent', figure: initial }])
  const absent = [{ login: 'absent-from-claims' }]
  assert.equal(await createClaimedAtlas('/', fallback, absent, claims), fallback)
  const atlas = await createClaimedAtlas('/', fallback, [{ login: 'Member' }, { login: 'TWIN' }], claims)
  const sprite = atlas.spriteFor('MEMBER')
  assert.equal(sprite, atlas.spriteFor('twin'))
  assert.equal(atlas.spriteFor('absent'), fallback.spriteFor('absent'))
  assert.notEqual(sprite.sheet, fallback.spriteFor('Member').sheet)
  const colors = sprite.sheet.getContext('2d').colors
  for (const key of ['outfit', 'armColor', 'eyeColor']) assert.ok(colors.has(palettes[key][custom[key]]))

  const portrait = canvas()
  portrait.width = 72
  portrait.height = 84
  drawPortrait(portrait, sprite)
  assert.deepEqual(portrait.getContext('2d').lastImage, [sprite.sheet, 0, 0, 144, 168, 0, 0, 72, 84])

  const people = Array.from({ length: 50 }, (_, i) => ({ login: 'user' + i }))
  const outfits = indexClaims(people.map(({ login }, i) => ({ login, figure: { ...initial, outfit: i % 8, hair: Math.floor(i / 8) } })))
  const packed = await createClaimedAtlas('/', fallback, people, outfits)
  const first = packed.spriteFor('user0'), last = packed.spriteFor('user49')
  assert.deepEqual([first.tile, first.sheet.width, first.sheet.height], [0, 1152, 1008])
  assert.notEqual(first.sheet, last.sheet)
  assert.deepEqual([last.tile, last.sheet.width, last.sheet.height], [1, 288, 168])
})

test('an obsolete release cannot create a claimed atlas', async () => {
  await assert.rejects(createClaimedAtlas('/', null, [], indexClaims(), AbortSignal.abort()), { name: 'AbortError' })
})

test('stable account IDs retain a published look after a rename and isolate reused handles', async t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: canvas } })
  t.after(() => previous ? Object.defineProperty(globalThis, 'document', previous) : delete globalThis.document)
  const fallback = await createGraduationAtlas('/')
  const claims = indexClaims([{ login: 'renamed', githubId: '2', figure: initial }])
  const atlas = await createClaimedAtlas('/', fallback, [
    { login: 'old-login', githubId: 2 }, { login: 'renamed', githubId: '9' }
  ], claims)
  const published = atlas.spriteFor('old-login', 0, '2')
  assert.notEqual(published.sheet, fallback.spriteFor('old-login').sheet)
  assert.equal(atlas.spriteFor('renamed', 0, '2'), published)
  assert.equal(atlas.spriteFor('renamed', 1, '9'), fallback.spriteFor('renamed'))
})
