import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { Box3, Color, Vector3 } from 'three'
import { partColor } from '../src/figure-colors.js'
import { counts, initial, makeFigure, pairedParts, palettes } from '../src/figurine.js'
import { messages } from '../src/locale.js'
import { loadParts } from '../src/meshy.js'
import { partColorFields } from '../src/options.js'
import { findPlazaTasks, inspectGLB, submitPreviews } from '../scripts/meshy-batch.mjs'
import { identifyPrompt, jobs, pilotPrompt, previewRequest } from '../scripts/meshy-plan.mjs'

const taskId = '018a210d-8ba4-705c-b111-1f1776f7f578'
const savedPilot = { type: 'text-to-3d-preview', id: taskId, prompt: pilotPrompt, status: 'IN_PROGRESS' }

test('the approved plan covers every modeled style in 53 T2 slots', () => {
  assert.equal(jobs.length, 53)
  assert.equal(new Set(jobs.map(job => job.slot)).size, jobs.length)
  for (const [part, options] of Object.entries(counts)) {
    const first = part === 'extras' ? 1 : 0
    assert.deepEqual(jobs.filter(job => job.part === part).map(job => job.index), Array.from({ length: options - first }, (_, index) => first + index))
    for (const [language, strings] of Object.entries(messages)) {
      assert.equal(strings.styles[part].length, options, `${language} ${part}`)
    }
  }
  assert.equal(identifyPrompt(pilotPrompt), jobs[0])
  const vest = jobs.find(job => job.slot === 'body-6')
  assert.equal(identifyPrompt(vest.prompt), vest)
  assert.equal(previewRequest(vest).target_polycount, 2600)
  assert.equal(identifyPrompt('unrelated prompt'), undefined)
  assert.deepEqual(previewRequest(jobs[0]), {
    mode: 'preview',
    ai_model: 'meshy-t2',
    model_type: 'smart-topology',
    target_polycount: 1000,
    target_formats: ['glb'],
    prompt: jobs[0].prompt
  })
})

test('every shipped Meshy choice has a loadable GLB', async () => {
  const file = new URL('../public/models/meshy-parts.json', import.meta.url)
  const manifest = JSON.parse(await readFile(file, 'utf8'))
  assert.deepEqual(manifest.map(entry => entry.file).sort(), jobs.map(job => `${job.slot}.glb`).sort())
  for (const { file: model, rotation, minY } of manifest) {
    await inspectGLB(await readFile(new URL(model, file)), rotation, minY)
  }
})

test('the unloaded editor keeps the same automatic colors as the 3D renderer', () => {
  for (const [skin, shade] of palettes.skin.entries()) {
    const figure = { ...initial, skin }
    assert.equal(partColor(figure, 'nose'), new Color(shade).lerp(new Color('#ef9e8b'), 0.18).getStyle())
    assert.equal(partColor(figure, 'mouth'), new Color(shade).lerp(new Color('#611e3e'), 0.72).getStyle())
  }
  for (const [outfit, shade] of palettes.outfit.entries()) {
    assert.equal(partColor({ ...initial, outfit, shoes: 1 }, 'shoes'), new Color(shade).multiplyScalar(0.44).getStyle())
  }
})

test('visible figures share model requests and previously fitted parts', async t => {
  const directory = new URL('../public/models/', import.meta.url)
  const base = 'https://lazy-meshes.example.test/'
  const requests = []
  let canLoadCurls = false
  t.mock.method(globalThis, 'fetch', async url => {
    const file = url.slice(`${base}models/`.length)
    requests.push(file)
    if (file === 'hair-1.glb' && !canLoadCurls) return new Response(null, { status: 503 })
    return new Response(await readFile(new URL(file, directory)))
  })
  await loadParts(base, [])
  assert.deepEqual(requests, [])

  const curled = { ...initial, hair: 1 }
  const variant = { ...initial, body: counts.body - 1, extras: counts.extras - 1 }
  await Promise.all([loadParts(base, [initial, curled]), loadParts(base, variant)])
  assert.equal(requests.length, 12)
  assert.equal(requests.length, new Set(requests).size)
  assert.equal(requests.includes('eyes-1.glb'), false)

  canLoadCurls = true
  await Promise.all([loadParts(base, curled), loadParts(base, [initial, curled, variant])])
  assert.deepEqual(requests.slice(12), ['hair-1.glb'])
  assert.equal(await loadParts(base, curled), 8)
  assert.equal(requests.length, 13)
})

test('selecting any installed style replaces only its fitted Meshy part', async t => {
  const directory = new URL('../public/models/', import.meta.url)
  const base = 'https://example.test/'
  t.mock.method(globalThis, 'fetch', async url => new Response(await readFile(new URL(url.slice(`${base}models/`.length), directory))))
  assert.equal(await loadParts(base), jobs.length)

  const stripedTee = makeFigure({ ...initial, body: 3 })
  assert.equal(stripedTee.children.filter(mesh => mesh.geometry.type === 'TubeGeometry').length, 3)

  const fitted = figure => makeFigure(figure).children.filter(mesh => mesh.geometry.type === 'BufferGeometry')
  for (const [part, count] of Object.entries(counts)) {
    const paired = pairedParts.has(part)
    for (let index = 0; index < count; index++) {
      const selection = { ...initial, [part]: index }
      const reference = fitted({ ...initial, [part]: (index + 1) % count })
      const different = fitted(selection).filter(mesh => !reference.some(other => other.geometry === mesh.geometry))
      const empty = part === 'extras' && index === 0
      const slot = `${part}-${index}`
      assert.equal(different.length, empty ? 0 : paired ? 2 : 1, slot)
      for (const mesh of different) {
        const bounds = new Box3().setFromObject(mesh, true)
        assert.ok(bounds.getSize(new Vector3()).toArray().every(size => Number.isFinite(size) && size > 0), slot)
      }
      if (paired) {
        const [left, right] = different
        assert.deepEqual(left.position.toArray(), [-right.position.x, right.position.y, right.position.z], slot)
        assert.notEqual(left.geometry, right.geometry, slot)
      }
      if (part === 'shoes') {
        const [left, right] = different.map(mesh => new Box3().setFromObject(mesh, true))
        assert.ok(left.max.x < right.min.x, slot)
        for (const shoe of [left, right]) assert.ok(Math.abs(shoe.min.y - 0.052) < 0.001, slot)
      }
      const fallback = new Box3().setFromObject(makeFigure(selection, { primitiveOnly: true }), true)
      assert.ok(fallback.getSize(new Vector3()).toArray().every(size => Number.isFinite(size) && size > 0), slot)
    }
  }

  const selection = { ...initial, extras: 1, armColor: 1 }
  const original = fitted(selection)
  for (const part of Object.keys(counts)) {
    const key = partColorFields[part]
    const recolored = fitted({ ...selection, [key]: 3 })
    const changes = recolored.filter((mesh, i) => mesh.material !== original[i].material)
    assert.equal(changes.length, pairedParts.has(part) ? 2 : 1, part)
    assert.ok(changes.every(mesh => mesh.material.color.equals(new Color(palettes[key][3]))), part)
    assert.ok(recolored.every((mesh, i) => mesh.geometry === original[i].geometry), part)
  }
})

test('a known pilot or an ambiguous prior submit never creates a duplicate', async () => {
  const work = await mkdtemp(join(tmpdir(), 'plaza-meshy-'))
  try {
    let submissions = 0
    const request = async (path, body) => {
      if (path.includes('page_num=1&')) return Array(100).fill({ type: 'image-to-3d' })
      if (path.includes('page_num=2&')) return [savedPilot, savedPilot]
      if (path.endsWith('/balance')) return { balance: 300 }
      if (body) {
        submissions++
        throw new Error('Request timed out.')
      }
      throw new Error('Unexpected request')
    }
    const matches = await findPlazaTasks(request)
    assert.deepEqual(matches.get('hair-0'), [savedPilot])
    assert.deepEqual(await submitPreviews(request, [jobs[0]], matches, work), [])
    await assert.rejects(submitPreviews(async () => ({ balance: 4 }), [jobs[1]], matches, work), /5-credit batch/)
    await assert.rejects(submitPreviews(request, [jobs[1]], matches, work), /Check Meshy task history/)
    await assert.rejects(submitPreviews(request, [jobs[1]], matches, work), /prior submission/)
    assert.equal(submissions, 1)
  } finally {
    await rm(work, { recursive: true, force: true })
  }
})

function testGLB() {
  const vertices = [[0, 0, 0], [2, 0, 0], [0.3, 1, 0], [0, 0, 1]]
  const indices = [0, 2, 1, 0, 1, 3, 0, 3, 2, 1, 2, 3]
  const floats = indices.flatMap(index => vertices[index])
  const binary = Buffer.alloc(floats.length * 4)
  floats.forEach((coordinate, i) => binary.writeFloatLE(coordinate, i * 4))
  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: indices.length, type: 'VEC3', min: [0, 0, 0], max: [2, 1, 1] }],
    bufferViews: [{ buffer: 0, byteLength: binary.length }],
    buffers: [{ byteLength: binary.length }]
  }
  const json = JSON.stringify(gltf)
  const metadata = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4))
  const header = Buffer.alloc(20)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(28 + metadata.length + binary.length, 8)
  header.writeUInt32LE(metadata.length, 12)
  header.writeUInt32LE(0x4e4f534a, 16)
  const chunk = Buffer.alloc(8)
  chunk.writeUInt32LE(binary.length, 0)
  chunk.writeUInt32LE(0x004e4942, 4)
  return Buffer.concat([header, metadata, chunk, binary])
}

test('installed GLB parts reflect asymmetric geometry and preserve face winding', async t => {
  const glb = testGLB()
  await inspectGLB(glb)
  await assert.rejects(inspectGLB(glb.subarray(1)), /GLB version 2/)
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('.json')) return Response.json([{ part: 'shoes', index: 0, file: 'shoes-0.glb' }])
    if (url.endsWith('shoes-0.glb')) return new Response(glb)
    assert.fail(`Unexpected URL request ${url}`)
  })
  assert.equal(await loadParts('https://example.test/contributors/', initial), 1)
  const figure = makeFigure(initial)
  const feet = figure.children.filter(mesh => mesh.geometry.type === 'BufferGeometry' && mesh.position.y < 0.5)
  assert.equal(feet.length, 2)
  assert.ok(feet[0].position.x < 0 && feet[1].position.x > 0)
  const original = feet[1].geometry.attributes.position
  const mirrored = feet[0].geometry.attributes.position
  for (let i = 0; i < mirrored.count; i++) {
    const paired = i % 3 === 0 ? i + 1 : i % 3 === 1 ? i - 1 : i
    assert.ok(mirrored.getX(i) === -original.getX(paired))
    assert.equal(mirrored.getY(i), original.getY(paired))
    assert.equal(mirrored.getZ(i), original.getZ(paired))
  }
  const { normal } = feet[0].geometry.attributes
  for (let i = 0; i < mirrored.count; i += 3) {
    const [a, b, c] = Array.from({ length: 3 }, (_, index) => new Vector3().fromBufferAttribute(mirrored, i + index))
    assert.ok(b.sub(a).cross(c.sub(a)).dot(new Vector3().fromBufferAttribute(normal, i)) > 0)
  }
})
