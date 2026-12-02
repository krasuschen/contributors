import { claimForMember } from './public-claims.js'
import { githubId } from './github.js'
import * as T from 'three'
import { editions } from './editions.js'
import { makeFigure, partColor } from './figurine.js'
import { drawGraduationFigure, spriteIndex } from './graduation-stage.js'
import { loadParts } from './meshy.js'
import { lightScene } from './plaza.js'
import { counts, initial } from './selection.js'

// Keep sheets small enough for mobile canvases. Tiles use the same baseline on every page.
const columns = 8
const rows = 6
const pageSize = columns * rows
const tileWidth = 144
const tileHeight = 168
const modelLoads = new Map()

function canvas(width, height) {
  const element = document.createElement('canvas')
  element.width = width
  element.height = height
  return element
}

function classLooks() {
  let seed = 941735
  function pick(count) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor(seed / 4294967296 * count)
  }
  return Array.from({ length: pageSize }, (_, i) => {
    const figure = editions[i]?.figure ?? {
      ...initial,
      ...Object.fromEntries(Object.entries(counts).map(([part, count]) => [part, pick(count)])),
      dye: pick(6),
      skin: (i + Math.floor(i / 6)) % 6,
      outfit: (i * 5 + Math.floor(i / 8)) % 8,
      shoeColor: pick(9),
      accessoryColor: pick(9)
    }
    return { figure, rotation: (pick(7) - 3) * 0.068 }
  })
}

// Center using visible pixels so wide accessories and tall hairstyles share the
// same framing. Shadows and the selection ring are painted by the stage.
function copyFigure(source, target, index) {
  const { width, height } = source.canvas
  const { data } = source.getImageData(0, 0, width, height)
  let left = width, right = -1, top = height, bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] <= 3) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = y
    }
  }
  if (bottom < top) throw new Error('Figure rendering was interrupted')
  const w = right - left + 1, h = bottom - top + 1
  const scale = Math.min(160 / h, tileWidth / w)
  const drawnWidth = w * scale, drawnHeight = h * scale
  const x = index % columns * tileWidth + (tileWidth - drawnWidth) / 2
  const y = Math.floor(index / columns) * tileHeight + 165 - drawnHeight
  target.drawImage(source.canvas, left, top, w, h, x, y, drawnWidth, drawnHeight)
}

async function renderModels(targets, looks, base, signal) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  try {
    renderer.setSize(288, 356, false)
    renderer.setClearColor(0, 0)
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.06
    // makeFigure also builds any part whose GLB did not load.
    if (!modelLoads.has(base)) modelLoads.set(base, loadParts(base).catch(() => 0))
    await modelLoads.get(base)
    const scene = new T.Scene()
    lightScene(scene)
    const group = new T.Group()
    scene.add(group)
    const half = 2.15, side = half * 288 / 356
    const camera = new T.OrthographicCamera(-side, side, half, -half, 0.1, 20)
    camera.position.set(0, 2.51, 8)
    camera.lookAt(0, 1.97, 0)
    const source = canvas(288, 356).getContext('2d', { willReadFrequently: true })
    for (const [index, { figure, rotation }] of looks.entries()) {
      signal?.throwIfAborted()
      group.clear()
      group.rotation.y = rotation
      group.add(makeFigure(figure))
      renderer.render(scene, camera)
      source.clearRect(0, 0, 288, 356)
      source.drawImage(renderer.domElement, 0, 0)
      copyFigure(source, targets[Math.floor(index / pageSize)], index % pageSize)
      if (index % 4 === 3) await new Promise(resolve => setTimeout(resolve, 0))
    }
  } finally {
    renderer.dispose()
    renderer.forceContextLoss()
  }
}

// A Canvas-only class photo keeps selection and PNG export usable on devices
// without WebGL. Resolve colors with the same rules as the studio.
function renderIllustrations(ctx, looks) {
  function oval(x, y, rx, ry, color) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  for (const [i, { figure }] of looks.entries()) {
    ctx.save()
    ctx.translate(i % columns * tileWidth, Math.floor(i / columns) * tileHeight)
    const skin = partColor(figure, 'skin'), hair = partColor(figure, 'hair')
    const outfit = partColor(figure, 'body'), shoes = partColor(figure, 'shoes')
    for (const x of [57, 87]) {
      oval(x, 141, 10, 20, '#596073')
      oval(x, 157, 14, 8, shoes)
    }
    oval(72, 111, 26, 29, outfit)
    for (const x of [42, 102]) {
      oval(x, 108, 9, 15, partColor(figure, 'arms'))
      oval(x, 120, 7, 8, skin)
    }
    oval(72, 52, 41, 46, hair)
    oval(72, 59, 40, 37, skin)
    oval(64, 32, 31, 16, hair)
    if (figure.hair === 4 || figure.hair === 5) oval(87, 17, 14, 12, hair)
    for (const x of [56, 88]) oval(x, 59, 4, 5, partColor(figure, 'eyes'))
    oval(72, 73, 6, 2, partColor(figure, 'mouth'))
    ctx.restore()
  }
}

async function renderSprites(looks, base, simplified, signal) {
  const targets = []
  for (let start = 0; start < looks.length; start += pageSize) {
    const count = Math.min(pageSize, looks.length - start)
    const sheet = canvas(Math.min(count, columns) * tileWidth, Math.ceil(count / columns) * tileHeight)
    const ctx = sheet.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    targets.push(ctx)
  }
  if (!simplified) {
    try {
      await renderModels(targets, looks, base, signal)
    } catch {
      signal?.throwIfAborted()
      simplified = true
    }
  }
  if (simplified) {
    for (const [page, ctx] of targets.entries()) {
      signal?.throwIfAborted()
      renderIllustrations(ctx, looks.slice(page * pageSize, (page + 1) * pageSize))
      if (page + 1 < targets.length) await new Promise(resolve => setTimeout(resolve, 0))
    }
  }
  signal?.throwIfAborted()
  const sprites = looks.map((_, i) => ({ sheet: targets[Math.floor(i / pageSize)].canvas, tile: i % pageSize }))
  return { sprites, simplified }
}

export async function createGraduationAtlas(base) {
  const { sprites, simplified } = await renderSprites(classLooks(), base, false)
  return { simplified, spriteFor: (login, index) => sprites[spriteIndex(login, index)] }
}

export async function createClaimedAtlas(base, fallback, contributors, claims, signal) {
  signal?.throwIfAborted()
  const byLogin = new Map(), byId = new Map(), byFigure = new Map(), looks = []
  for (const member of contributors) {
    const key = member.login.toLowerCase()
    const figure = claimForMember(claims, member)
    if (!figure) continue
    const config = JSON.stringify(figure)
    if (!byFigure.has(config)) {
      byFigure.set(config, looks.length)
      looks.push({ figure, rotation: 0 })
    }
    const tile = byFigure.get(config)
    const id = githubId(member.githubId)
    if (id) byId.set(id, tile)
    byLogin.set(key, { id, tile })
  }
  if (!looks.length) return fallback
  const { sprites, simplified } = await renderSprites(looks, base, fallback.simplified, signal)
  return {
    simplified,
    spriteFor(login, index, memberId) {
      const named = byLogin.get(login?.toLowerCase())
      const id = githubId(memberId)
      const tile = id ? byId.get(id) ?? (named?.id ? undefined : named?.tile) : named?.tile
      return sprites[tile] ?? fallback.spriteFor(login, index, id)
    }
  }
}

export function drawPortrait(canvas, { sheet, tile }) {
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  drawGraduationFigure(ctx, sheet, tile, 0, 0, canvas.width, canvas.height)
}
