import * as T from 'three'
import { seeded } from '../plaza.js'
import { AQUARIUM_TIERS, TANK_BOTTOM, WATERLINE_Y, clamp } from './metrics.js'

// Procedural stone and sand. Flat single-colour MeshStandardMaterials read as clay or
// plastic at this camera distance; a grain map plus a matching bump map is what makes
// the diorama floor feel carved and weathered.

// Baking a 256x256 grain map costs ~20ms, and the stage is torn down and rebuilt on every
// release switch. Keying the result on the options makes the second build free and lets
// three.js reuse the GPU upload instead of re-sending ~6MB of textures.
const bakeCache = new Map()
function baked(key, make) {
  let hit = bakeCache.get(key)
  if (!hit) bakeCache.set(key, hit = make())
  return hit
}

function smoothstep(t) {
  return t * t * (3 - 2 * t)
}

// Tileable value noise: a coarse random lattice resampled with smoothstep interpolation.
function noiseLayer(size, cells, random) {
  const grid = new Float32Array(cells * cells)
  for (let i = 0; i < grid.length; i++) grid[i] = random()
  const out = new Float32Array(size * size)
  const step = cells / size
  for (let y = 0; y < size; y++) {
    const gy = y * step
    const y0 = Math.floor(gy) % cells
    const y1 = (y0 + 1) % cells
    const fy = smoothstep(gy - Math.floor(gy))
    for (let x = 0; x < size; x++) {
      const gx = x * step
      const x0 = Math.floor(gx) % cells
      const x1 = (x0 + 1) % cells
      const fx = smoothstep(gx - Math.floor(gx))
      const top = grid[y0 * cells + x0] * (1 - fx) + grid[y0 * cells + x1] * fx
      const bottom = grid[y1 * cells + x0] * (1 - fx) + grid[y1 * cells + x1] * fx
      out[y * size + x] = top * (1 - fy) + bottom * fy
    }
  }
  return out
}

function fbm(size, { seed = 1, cells = 4, octaves = 5, gain = 0.5 } = {}) {
  const random = seeded(seed)
  const out = new Float32Array(size * size)
  let amplitude = 1
  let total = 0
  for (let o = 0; o < octaves; o++) {
    const layer = noiseLayer(size, cells * 2 ** o, random)
    for (let i = 0; i < out.length; i++) out[i] += layer[i] * amplitude
    total += amplitude
    amplitude *= gain
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}

// Stone and sand both paint one height field into a tinted colour map and a matching
// greyscale bump map. Only the height expression and the shading contrast differ.
function heightFieldMaps(size, base, contrast, heightAt) {
  const [r, g, b] = rgbOf(base)
  const colorCanvas = canvasOf(size)
  const bumpCanvas = canvasOf(size)
  const colorCtx = colorCanvas.getContext('2d')
  const bumpCtx = bumpCanvas.getContext('2d')
  const colorData = colorCtx.createImageData(size, size)
  const bumpData = bumpCtx.createImageData(size, size)

  for (let i = 0; i < size * size; i++) {
    const height = heightAt(i, i % size, (i / size) | 0)
    const shade = (height - 0.5) * contrast
    const toward = shade > 0 ? 255 : 0
    const amount = Math.abs(shade)
    const p = i * 4
    colorData.data[p] = mixChannel(r, toward, amount)
    colorData.data[p + 1] = mixChannel(g, toward, amount)
    colorData.data[p + 2] = mixChannel(b, toward, amount)
    colorData.data[p + 3] = 255
    const level = Math.round(height * 255)
    bumpData.data[p] = bumpData.data[p + 1] = bumpData.data[p + 2] = level
    bumpData.data[p + 3] = 255
  }
  colorCtx.putImageData(colorData, 0, 0)
  bumpCtx.putImageData(bumpData, 0, 0)
  return { colorCanvas, bumpCanvas, colorCtx, bumpCtx }
}

function canvasOf(size) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  return canvas
}

function toTexture(canvas, repeat = 1, srgb = true) {
  const tex = new T.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.anisotropy = 4
  return tex
}

function mixChannel(base, shade, amount) {
  return Math.max(0, Math.min(255, Math.round(base + (shade - base) * amount)))
}

function rgbOf(hex) {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

// Weathered stone: mottled grain, darker pitting, a few hairline fractures.
function stoneTexture({ base = '#b9bdc4', seed = 7, size = 256, contrast = 0.3, cracks = 5 } = {}) {
  const grain = fbm(size, { seed, cells: 3, octaves: 5 })
  const pits = fbm(size, { seed: seed * 31 + 11, cells: 12, octaves: 3 })
  const { colorCanvas, bumpCanvas, colorCtx, bumpCtx } =
    heightFieldMaps(size, base, contrast, i => grain[i] * 0.74 + pits[i] * 0.26)

  // Fractures run across both maps so they darken and recess together.
  const random = seeded(seed * 7 + 3)
  for (const ctx of [colorCtx, bumpCtx]) {
    const dark = ctx === colorCtx ? 'rgba(48, 52, 60, 0.5)' : 'rgba(0, 0, 0, 0.72)'
    ctx.lineCap = 'round'
    ctx.strokeStyle = dark
    for (let c = 0; c < cracks; c++) {
      let x = random() * size
      let y = random() * size
      let angle = random() * Math.PI * 2
      ctx.lineWidth = 0.7 + random() * 1.4
      ctx.beginPath()
      ctx.moveTo(x, y)
      const segments = 4 + Math.floor(random() * 5)
      for (let s = 0; s < segments; s++) {
        angle += (random() - 0.5) * 1.1
        x += Math.cos(angle) * size * 0.09
        y += Math.sin(angle) * size * 0.09
        ctx.lineTo(x, y)
      }
      ctx.stroke()
    }
  }

  return { map: toTexture(colorCanvas), bumpMap: toTexture(bumpCanvas, 1, false) }
}

export function stoneMaterial({ base, seed, bumpScale = 0.055, contrast, cracks } = {}) {
  const { map, bumpMap } = baked(`stone:${base}:${seed}:${contrast}:${cracks}`,
    () => stoneTexture({ base, seed, contrast, cracks }))
  return new T.MeshStandardMaterial({ map, bumpMap, bumpScale, roughness: 0.92, metalness: 0.02 })
}

// Overlapping blue roof shingles with dark course seams and per-tile tonal variation.
export function roofTileMaterial({ repeatX = 3, repeatY = 3 } = {}) {
  // The bake is identical for every repeat, so it happens once; cloning a texture shares
  // its Source, which means three.js uploads the shingles to the GPU a single time.
  const { map: baseMap, bumpMap: baseBump } = baked('roof', roofTileTextures)
  const map = baseMap.clone()
  const bumpMap = baseBump.clone()
  map.repeat.set(repeatX, repeatY)
  bumpMap.repeat.set(repeatX, repeatY)
  return new T.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.08, roughness: 0.56, metalness: 0.08 })
}

function roofTileTextures() {
  const size = 256
  const rows = 8
  const cols = 6
  const rowH = size / rows
  const colW = size / cols
  const random = seeded(577)

  const colorCanvas = canvasOf(size)
  const colorCtx = colorCanvas.getContext('2d')
  const bumpCanvas = canvasOf(size)
  const bumpCtx = bumpCanvas.getContext('2d')

  colorCtx.fillStyle = '#24467c'
  colorCtx.fillRect(0, 0, size, size)
  bumpCtx.fillStyle = '#303030'
  bumpCtx.fillRect(0, 0, size, size)

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5)
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset
      const y = r * rowH
      const tone = random()
      const grad = colorCtx.createLinearGradient(x, y, x, y + rowH)
      grad.addColorStop(0, tone > 0.5 ? '#5b93d6' : '#4d85ca')
      grad.addColorStop(0.75, tone > 0.35 ? '#3a6eb6' : '#3263a8')
      grad.addColorStop(1, '#264f8f')
      colorCtx.fillStyle = grad
      colorCtx.fillRect(x + 1.5, y + 1, colW - 3, rowH - 2.5)
      colorCtx.strokeStyle = 'rgba(20, 34, 62, 0.72)'
      colorCtx.lineWidth = 2
      colorCtx.strokeRect(x + 1, y + 0.5, colW - 2, rowH - 1.5)

      const bGrad = bumpCtx.createLinearGradient(x, y, x, y + rowH)
      bGrad.addColorStop(0, '#787878')
      bGrad.addColorStop(0.85, '#eaeaea')
      bGrad.addColorStop(1, '#222222')
      bumpCtx.fillStyle = bGrad
      bumpCtx.fillRect(x + 1.5, y + 1, colW - 3, rowH - 2)
    }
  }

  return { map: toTexture(colorCanvas, 1), bumpMap: toTexture(bumpCanvas, 1, false) }
}

// Diamond-hatched golden pineapple rind for the miniature reef house.
export function pineappleMaterial() {
  return baked('pineapple', bakePineappleMaterial)
}

function bakePineappleMaterial() {
  const size = 256
  const step = 32
  const colorCanvas = canvasOf(size)
  const colorCtx = colorCanvas.getContext('2d')
  const bumpCanvas = canvasOf(size)
  const bumpCtx = bumpCanvas.getContext('2d')

  colorCtx.fillStyle = '#e59a28'
  colorCtx.fillRect(0, 0, size, size)
  bumpCtx.fillStyle = '#c8c8c8'
  bumpCtx.fillRect(0, 0, size, size)

  // Subtle diamond scale highlights + recessed cross-hatch grooves.
  for (let y = -size; y < size * 2; y += step) {
    colorCtx.strokeStyle = 'rgba(154, 86, 14, 0.72)'
    colorCtx.lineWidth = 3
    bumpCtx.strokeStyle = '#303030'
    bumpCtx.lineWidth = 4
    for (const ctx of [colorCtx, bumpCtx]) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(size, y + size)
      ctx.moveTo(0, y + size)
      ctx.lineTo(size, y)
      ctx.stroke()
    }
  }
  colorCtx.fillStyle = 'rgba(255, 224, 128, 0.45)'
  for (let y = step / 2; y < size; y += step) {
    for (let x = step / 2; x < size; x += step) {
      colorCtx.beginPath()
      colorCtx.arc(x, y, 4.5, 0, Math.PI * 2)
      colorCtx.fill()
    }
  }

  const map = toTexture(colorCanvas, 2)
  const bumpMap = toTexture(bumpCanvas, 2, false)
  return new T.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.065, roughness: 0.58, metalness: 0.02 })
}

// Rippled seabed: fine grain modulated by wave ridges, so raking light catches the crests.
export function sandMaterial({ base = '#ded2b6', size = 256, repeat = 3 } = {}) {
  const { map, bumpMap } = baked(`sand:${base}:${size}:${repeat}`, () => {
    const grain = fbm(size, { seed: 21, cells: 16, octaves: 4 })
    const drift = fbm(size, { seed: 99, cells: 3, octaves: 3 })
    const tau = Math.PI * 2
    const { colorCanvas, bumpCanvas } = heightFieldMaps(size, base, 0.17, (i, x, y) => {
      // Two crossing wave sets, strongly warped by low-frequency drift, so the bed does
      // not read as corduroy. Integer frequencies keep it seamless across the tile edge.
      const warp = drift[i] * 9
      const ripple =
        (Math.sin((y / size) * tau * 5 + warp) * 0.5 + 0.5) * 0.62 +
        (Math.sin((x / size) * tau * 3 - (y / size) * tau * 2 + warp * 0.7) * 0.5 + 0.5) * 0.38
      return ripple * 0.46 + grain[i] * 0.54
    })
    return { map: toTexture(colorCanvas, repeat), bumpMap: toTexture(bumpCanvas, repeat, false) }
  })
  return new T.MeshStandardMaterial({ map, bumpMap, bumpScale: 0.09, roughness: 0.96, metalness: 0 })
}

// Continuous Beer-Lambert-inspired underwater light falloff anchored to the five dive
// tiers, with cosine blending and subtle 1-LSB dithering so depth reads cleanly without
// harsh horizontal banding lines.
const WATER_COLORS = [
  [236, 248, 254, 1],
  [220, 241, 252, 1],
  [176, 217, 244, 1],
  [128, 184, 227, 1],
  [82, 143, 203, 1],
  [46, 99, 156, 1]
]

const TINT_COLORS = [
  [188, 224, 248, 0.015],
  [162, 208, 240, 0.035],
  [126, 180, 224, 0.085],
  [92, 148, 205, 0.145],
  [62, 114, 176, 0.205],
  [38, 82, 140, 0.27]
]

function tierAnchors(colors) {
  const span = TANK_BOTTOM - WATERLINE_Y
  const centers = AQUARIUM_TIERS.map(tier => clamp(((tier.spawnY[0] + tier.spawnY[1]) / 2 - WATERLINE_Y) / span, 0.04, 0.96))
  return [
    [0, colors[0]],
    ...centers.slice(0, -1).map((at, i) => [at, colors[i + 1]]),
    [1, colors[colors.length - 1]]
  ]
}

function sampleAnchors(anchors, t) {
  const clamped = clamp(t, 0, 1)
  for (let i = 0; i < anchors.length - 1; i++) {
    const [t0, c0] = anchors[i]
    const [t1, c1] = anchors[i + 1]
    if (clamped <= t1 || i === anchors.length - 2) {
      const span = Math.max(1e-5, t1 - t0)
      const u = clamp((clamped - t0) / span, 0, 1)
      // Cosine-smoothed ease keeps derivatives continuous across anchor joins.
      const k = 0.5 - 0.5 * Math.cos(u * Math.PI)
      return [
        c0[0] + (c1[0] - c0[0]) * k,
        c0[1] + (c1[1] - c0[1]) * k,
        c0[2] + (c1[2] - c0[2]) * k,
        c0[3] + (c1[3] - c0[3]) * k
      ]
    }
  }
  return anchors[anchors.length - 1][1]
}

function smoothColumnTexture(anchors, width = 8, height = 512) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d')
  const image = ctx.createImageData(width, height)
  const rand = seeded(409)
  for (let y = 0; y < height; y++) {
    const t = y / Math.max(1, height - 1)
    const [r, g, b, a] = sampleAnchors(anchors, t)
    for (let x = 0; x < width; x++) {
      // Half-step dither eliminates 8-bit colour stepping across tall panes.
      const dither = (rand() - 0.5) * 0.9
      const p = (y * width + x) * 4
      image.data[p] = clamp(Math.round(r + dither), 0, 255)
      image.data[p + 1] = clamp(Math.round(g + dither), 0, 255)
      image.data[p + 2] = clamp(Math.round(b + dither), 0, 255)
      image.data[p + 3] = clamp(Math.round(a * 255), 0, 255)
    }
  }
  ctx.putImageData(image, 0, 0)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.minFilter = T.LinearFilter
  tex.magFilter = T.LinearFilter
  return tex
}

export function gradientTexture(stops, width = 8, height = 512) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d')
  const grad = ctx.createLinearGradient(0, 0, 0, height)
  for (const [at, color] of stops) grad.addColorStop(at, color)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, width, height)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  return tex
}

// Tileable caustic filaments: far softer than hard-edged god-ray rectangles.
export function causticTexture() {
  return baked('caustic', bakeCausticTexture)
}

function bakeCausticTexture() {
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const image = ctx.createImageData(size, size)
  const tau = Math.PI * 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const a = Math.sin(u * tau * 2 + 1.3 * Math.sin(v * tau * 3))
      const b = Math.sin(v * tau * 2 + 1.1 * Math.sin(u * tau * 2))
      const value = Math.pow(Math.max(0, a), 14) + Math.pow(Math.max(0, b), 14)
      const level = Math.min(255, Math.round(value * 190))
      const i = (y * size + x) * 4
      image.data[i] = image.data[i + 1] = image.data[i + 2] = 255
      image.data[i + 3] = level
    }
  }
  ctx.putImageData(image, 0, 0)

  // Blur across a 3x3 tiling, then crop the middle tile so the softened result still wraps.
  const spread = document.createElement('canvas')
  spread.width = spread.height = size * 3
  const spreadCtx = spread.getContext('2d')
  spreadCtx.filter = 'blur(4px)'
  for (let ty = 0; ty < 3; ty++) for (let tx = 0; tx < 3; tx++) spreadCtx.drawImage(c, tx * size, ty * size)
  ctx.clearRect(0, 0, size, size)
  ctx.drawImage(spread, size, size, size, size, 0, 0, size, size)

  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(3.2, 1.6)
  return tex
}

export function waterBandTexture() {
  return baked('waterBand', () => smoothColumnTexture(tierAnchors(WATER_COLORS)))
}

export function waterTintTexture() {
  return baked('waterTint', () => smoothColumnTexture(tierAnchors(TINT_COLORS)))
}

