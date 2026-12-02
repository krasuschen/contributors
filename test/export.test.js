import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { counts, initial } from '../src/figurine.js'
import { contributorNumber } from '../src/github.js'
import { loadParts } from '../src/meshy.js'
import { makeShareUrl, readShareUrl, xIntent } from '../src/share.js'
import { printableSTL } from '../src/print.js'

test('figure links round-trip the complete selection, locale, and public handle', () => {
  const figure = { ...initial, outfit: 7, extras: 5, eyes: 3 }
  const url = makeShareUrl('https://example.test/contributors/?unrelated=1#studio', figure, 'crazywoola', 'ja')
  assert.equal(url.pathname, '/contributors/')
  assert.equal(url.search, '')
  assert.deepEqual(readShareUrl(url.hash), { figure, login: 'crazywoola', language: 'ja' })
  assert.equal(readShareUrl('#figure=1zzzzzzzzzzzz'), null)
  assert.equal(new URL(xIntent('日本語', url)).searchParams.get('url'), url.href)
  const space = { ...initial, hair: 5, eyes: 5, ears: 5, body: 5, shoes: 5, extras: 6 }
  const spaceUrl = makeShareUrl(url, space, 'crazywoola', 'zh-CN')
  assert.deepEqual(readShareUrl(spaceUrl.hash), { figure: space, login: 'crazywoola', language: 'zh-CN' })
  const longHair = { ...space, hair: 6, dye: 3 }
  assert.deepEqual(readShareUrl(makeShareUrl(url, longHair, 'crazywoola', 'en').hash), { figure: longHair, login: 'crazywoola', language: 'en' })
  const outfitted = { ...initial, body: counts.body - 1, arms: counts.arms - 1, outfit: 4, armColor: 6 }
  assert.deepEqual(readShareUrl(makeShareUrl(url, outfitted, 'crazywoola', 'ja').hash), { figure: outfitted, login: 'crazywoola', language: 'ja' })
  assert.deepEqual(readShareUrl('#figure=1000000000100').figure, initial)
  const painted = { ...space, eyeColor: 7, noseColor: 3, mouthColor: 2, earColor: 4, armColor: 1, shoeColor: 8, accessoryColor: 5 }
  const paintedUrl = makeShareUrl(url, painted, 'crazywoola', 'en')
  const code = new URLSearchParams(paintedUrl.hash.slice(1)).get('figure')
  assert.ok(code.startsWith('2'))
  assert.deepEqual(readShareUrl(paintedUrl.hash), { figure: painted, login: 'crazywoola', language: 'en' })
  assert.equal(readShareUrl(`#figure=${code.slice(0, -1)}z`), null)
  assert.equal(readShareUrl(`#figure=${code.slice(0, -1)}`), null)
})

test('PNG contributor numbers use the complete history in chronological order', () => {
  const index = {
    complete: true,
    contributors: {
      alpha: { date: '2024-04-12T00:00:00Z', kind: 'pull', ref: '14' },
      beta: { date: '2024-04-12T00:00:00Z', kind: 'issue', ref: '2' },
      earlier: { date: '2024-04-11T00:00:00Z', kind: 'commit', ref: 'abcdef0' },
      last: { date: '2024-04-13T00:00:00Z', kind: 'pull', ref: '1' }
    }
  }
  assert.equal(contributorNumber(index, 'earlier'), 1)
  assert.equal(contributorNumber(index, 'ALPHA'), 2)
  assert.equal(contributorNumber(index, 'beta'), 3)
  assert.equal(contributorNumber(index, 'last'), 4)
  assert.equal(contributorNumber(index, 'live-only'), undefined)
  assert.equal(contributorNumber({ ...index, complete: false }, 'alpha'), undefined)
  assert.equal(contributorNumber(null, 'alpha'), undefined)
})

test('the print export fuses installed parts into an outward, closed, connected 80 mm Z-up solid', async t => {
  const directory = new URL('../public/models/', import.meta.url)
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(new URL(new URL(url).pathname.split('/').at(-1), directory))))
  const footwear = Array.from({ length: counts.shoes }, (_, shoes) => ({ ...initial, shoes }))
  const outfits = Array.from({ length: Math.max(counts.body, counts.arms) }, (_, index) => ({
    ...initial, body: index % counts.body, arms: index % counts.arms, shoes: (index + 1) % counts.shoes
  }))
  const featured = [
    { ...initial, hair: 4, arms: 1, ears: 4, extras: 4, shoes: 4 },
    { ...initial, hair: 5, eyes: 5, ears: 5, body: 5, shoes: 5, extras: 6 },
    { ...initial, hair: 6, body: 4, ears: 4, extras: 1 }
  ]
  for (const figure of [...footwear, ...outfits, ...featured]) {
    const fit = `body ${figure.body}, arms ${figure.arms}, shoes ${figure.shoes}, hair ${figure.hair}, extras ${figure.extras}`
    assert.equal(await loadParts('https://example.test/', figure), figure.extras ? 9 : 8, fit)
    const bytes = printableSTL(figure)
    const view = new DataView(bytes)
    const count = view.getUint32(80, true)
    assert.equal(bytes.byteLength, 84 + count * 50, fit)
    const edges = new Map()
    const roots = new Map()
    function root(key) {
      let parent = key
      while (roots.has(parent)) parent = roots.get(parent)
      while (roots.has(key) && roots.get(key) !== parent) {
        const next = roots.get(key)
        roots.set(key, parent)
        key = next
      }
      return parent
    }
    let min = Infinity
    let max = -Infinity
    let volume = 0
    for (let face = 0; face < count; face++) {
      const start = 96 + face * 50
      const vertices = Array.from({ length: 3 }, (_, vertex) => Array.from({ length: 3 }, (_, axis) => view.getFloat32(start + vertex * 12 + axis * 4, true)))
      const [a, b, c] = vertices
      min = Math.min(min, a[2], b[2], c[2])
      max = Math.max(max, a[2], b[2], c[2])
      volume += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])
      const keys = vertices.map(vertex => vertex.join(','))
      for (let i = 0; i < 3; i++) {
        const endpoints = [keys[i], keys[(i + 1) % 3]].sort()
        const edge = endpoints.join('|')
        edges.set(edge, (edges.get(edge) || 0) + 1)
        const u = root(endpoints[0])
        const v = root(endpoints[1])
        if (u !== v) roots.set(v, u)
      }
    }
    assert.ok(volume > 0, fit)
    assert.equal(min, 0, fit)
    assert.equal(max, 80, fit)
    assert.equal([...edges.values()].filter(n => n !== 2).length, 0, fit)
    assert.equal(new Set([...roots.keys()].map(root)).size, 1, fit)
  }
})
