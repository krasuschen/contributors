import assert from 'node:assert/strict'
import test from 'node:test'
import { createPremiereStage, logoTile } from '../src/graduation-premiere-stage.js'

function movie(t) {
  const images = [], labels = []
  function surface() {
    const ctx = new Proxy({
      drawImage(image, ...args) { images.push([image, ...args]) },
      fillText(text, ...args) { labels.push([text, ...args]) },
      measureText: text => ({ width: 14 * text.length }),
      createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} })
    }, { get: (obj, key) => obj[key] ?? (() => {}) })
    const canvas = { getContext: () => ctx }
    ctx.canvas = canvas
    return canvas
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: surface } })
  t.after(() => previous ? Object.defineProperty(globalThis, 'document', previous) : delete globalThis.document)
  const atlas = { spriteFor: login => ({ sheet: 'roster/' + login, tile: 0 }) }
  const snapshot = { tag: '1.0.0', repository: 'langgenius/dify', contributors: [
    { login: 'a', count: 5 }, { login: 'b', count: 3 }, { login: 'c', count: 1 }
  ] }
  const logo = { naturalWidth: 200, naturalHeight: 89 }
  const stage = createPremiereStage(surface(), { snapshot, atlas, logo }, 'en')
  const records = Array.from({ length: 12 }, (_, i) => ({ number: i + 10, author: ['a', 'b', 'c', 'guest'][i % 4] }))
  const groups = [0, 4, 8].map(start => ({ start, end: start + 4, featured: [start, start + 1, start + 2, start + 3] }))
  stage.setRecords(records, groups)
  stage.setGuestAtlas({ spriteFor: login => ({ sheet: 'claimed/' + login, tile: 0 }) })
  return { stage, records, images, labels }
}

test('each chapter features distinct clickable PRs together, including guest authors in their published outfits', t => {
  const { stage, records, images, labels } = movie(t)
  stage.draw(.47)
  assert.deepEqual(labels.filter(([text]) => /^#/.test(text)).map(([text]) => text), ['#10', '#11', '#12', '#13'])
  for (const [text, x, y] of labels.filter(([text]) => /^#/.test(text))) {
    assert.equal(stage.recordAt(x, y), records[Number(text.slice(1)) - 10])
  }
  assert.ok(images.some(([sheet]) => sheet === 'claimed/guest'))
  labels.length = 0
  stage.draw(1.53)
  const next = labels.filter(([text]) => /^#/.test(text))
  assert.equal(next.length, 4)
  assert.equal(stage.recordAt(next[0][1], next[0][2]), records[4])
})

test('reduced motion has a stable composition and every PR is inspectable on the finished logo', t => {
  const { stage, records, images } = movie(t)
  const frame = time => {
    images.length = 0
    stage.draw(time, true)
    return images.filter(([sheet]) => typeof sheet === 'string').map(([sheet, ...pos]) => [sheet, ...pos])
  }
  assert.deepEqual(frame(1.15), frame(1.82))
  stage.draw(4)
  for (let i = 0; i < records.length; i++) {
    const cell = logoTile(i, records.length)
    const x = 530 + (cell.x + cell.w / 2) * 140
    const y = 20 * 700 / 1040 + (cell.y + cell.h / 2) * 140 * 89 / 200
    assert.equal(stage.recordAt(x, y), records[i])
  }
  stage.draw(0)
  assert.equal(stage.recordAt(78, 62), null)
  stage.setRecords([], [])
  stage.draw(0)
  assert.equal(stage.recordAt(78, 62), null)
})
