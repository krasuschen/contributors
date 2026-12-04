import * as T from 'three'
import { classLooks } from '../graduation-atlas.js'
import { makeFigure, makeVinylMaterial } from '../figurine.js'
import { hashFraction, tierForCount } from './metrics.js'
import { spriteIndex } from '../graduation-stage.js'
import { loadParts } from '../meshy.js'
import { lightScene } from '../plaza.js'
import { claimForMember } from '../public-claims.js'

// Everything that differs between the two baked sheets. Keeping it in one table is what
// stops the frame count, the tile size and the bake camera drifting apart per mode.
export const SWIM_MODES = {
  swim: {
    frames: 6,
    tile: { w: 176, h: 144 },
    // Framed wide and slightly off-centre: the swim pose reaches forward with both arms.
    camera: { half: 2.45, position: [0.62, 1.35, 8], target: [0.62, 1.2, 0] }
  },
  float: {
    frames: 4,
    tile: { w: 152, h: 176 },
    camera: { half: 2.25, position: [0, 2.2, 8], target: [0, 1.75, 0] }
  }
}

const ROWS_PER_SHEET = 20

// The same 48 preset looks the roster, plaza and class photo draw from, so an unclaimed
// contributor swims as the figure they are shown as everywhere else on the site.
const presetLooks = classLooks().map(look => look.figure)

function attachSwimRing(root) {
  const ringGroup = new T.Group()
  ringGroup.position.set(0, 1.12, 0.04)
  ringGroup.rotation.x = Math.PI / 2
  const coralMat = new T.MeshStandardMaterial({ color: '#ff6b4a', roughness: 0.24, metalness: 0.04 })
  const stripeMat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.28 })
  const torus = new T.Mesh(new T.TorusGeometry(0.86, 0.24, 16, 32), coralMat)
  ringGroup.add(torus)
  for (let i = 0; i < 4; i++) {
    const band = new T.Mesh(new T.TorusGeometry(0.86, 0.246, 12, 10, 0.34), stripeMat)
    band.rotation.z = i * Math.PI / 2
    ringGroup.add(band)
  }
  root.add(ringGroup)
}

export const GEAR_SNORKEL = 0
export const GEAR_SCUBA = 1
export const GEAR_HELMET = 2

// The release's leading contributors get the pressure helmet. Tying it to a rank rather
// than to a commit threshold keeps its atlas cost at a fixed ceiling of HELMET_RANKS rows,
// however large the release is; a `count >= 30` rule would grow with the crowd.
export const HELMET_RANKS = 10

// L1 snorkels at the surface; everyone deeper is on scuba. One rig per tier used to make
// the same outfit a separate baked row at every depth, so the atlas grew with the crowd
// instead of with the number of distinct looks.
function gearClassFor(tier, topRanked = false) {
  if (tier <= 1) return GEAR_SNORKEL
  return topRanked ? GEAR_HELMET : GEAR_SCUBA
}

// Ranked the same way the roster is: commits descending, then login, so the helmets go to
// the people the leaderboard already shows on top. Ties are broken deterministically.
export function topRankedIndexes(contributors, limit = HELMET_RANKS) {
  return new Set(contributors
    .map((member, index) => ({ index, count: Math.max(0, Number(member?.count) || 0), login: String(member?.login ?? '') }))
    .sort((a, b) => b.count - a.count || a.login.toLowerCase().localeCompare(b.login.toLowerCase(), 'en'))
    .slice(0, Math.max(0, limit))
    .map(entry => entry.index))
}

function attachDiveGear(figure, gearClass) {
  const rig = figure?.userData?.rig
  if (!rig) return
  const frameMat = new T.MeshStandardMaterial({ color: '#0033ff', roughness: 0.3 })
  const glassMat = new T.MeshStandardMaterial({ color: '#9fe6ff', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.8 })
  const shellMat = new T.MeshStandardMaterial({ color: '#f2f6ff', roughness: 0.3, metalness: 0.06 })
  const hoseMat = new T.MeshStandardMaterial({ color: '#2b3c76', roughness: 0.5 })

  if (gearClass === GEAR_HELMET) {
    // Center the glass dome on the skull (head center is at y≈+0.64 in rig.head space),
    // and anchor the neck ring to the torso so tilting the head never swings it forward
    // into the outstretched swimming hands.
    const dome = new T.Mesh(new T.SphereGeometry(0.92, 20, 16), new T.MeshStandardMaterial({
      color: '#bdeaff', roughness: 0.1, metalness: 0.12, transparent: true, opacity: 0.42
    }))
    dome.position.set(0, 0.72, -0.02)
    const crest = new T.Mesh(new T.BoxGeometry(0.12, 0.22, 0.58), frameMat)
    crest.position.set(0, 1.56, -0.06)
    rig.head.add(dome, crest)

    const collar = new T.Mesh(new T.CylinderGeometry(0.58, 0.66, 0.16, 18), frameMat)
    collar.position.set(0, 1.88, 0)
    figure.add(collar)
  } else {
    const goggle = new T.Group()
    // Head local origin is (0, 1.93, 0), eyes are around (0, 0.62, 0.58). The mask has to sit
    // on the face: pushed out to the eye point it floated ahead of the nose, and in the
    // horizontal swim pose with the arms forward that read as a held weapon.
    goggle.position.set(0, 0.6, 0.5)
    // Thin frame, lens recessed inside it, and a band that actually wraps the skull.
    const rim = new T.BoxGeometry(0.8, 0.3, 0.12)
    const lens = new T.BoxGeometry(0.66, 0.21, 0.1)
    const rimMesh = new T.Mesh(rim, frameMat)
    const lensMesh = new T.Mesh(lens, glassMat)
    lensMesh.position.z = 0.03
    const strap = new T.Mesh(new T.TorusGeometry(0.6, 0.045, 8, 24), frameMat)
    strap.rotation.x = Math.PI / 2
    strap.scale.set(1.28, 1.06, 1)
    strap.position.set(0, 0, -0.48)
    goggle.add(rimMesh, lensMesh, strap)

    if (gearClass === GEAR_SNORKEL) {
      // Clip the snorkel tube flush to the side of the goggle strap instead of floating ahead of the cheek.
      const pipe = new T.Mesh(new T.CylinderGeometry(0.052, 0.052, 0.86, 10), shellMat)
      pipe.position.set(0.68, 0.22, -0.32)
      pipe.rotation.z = -0.1
      const tip = new T.Mesh(new T.SphereGeometry(0.072, 10, 8), frameMat)
      tip.position.set(0.73, 0.66, -0.32)
      const bend = new T.Mesh(new T.CylinderGeometry(0.045, 0.045, 0.36, 8), shellMat)
      bend.position.set(0.54, -0.22, -0.18)
      bend.rotation.set(0.72, 0, 0.65)
      goggle.add(pipe, tip, bend)
    }
    rig.head.add(goggle)
  }

  if (gearClass !== GEAR_SNORKEL) {
    const finMat = makeVinylMaterial('#0033ff')
    for (const [leg, side] of [[rig.leftLeg, -1], [rig.rightLeg, 1]]) {
      const fin = new T.Mesh(new T.BoxGeometry(0.3, 0.06, 0.64), finMat)
      fin.position.set(side * 0.03, -1.04, 0.22)
      fin.rotation.x = 0.92
      leg.add(fin)
    }
  }

  if (gearClass !== GEAR_SNORKEL) {
    // Back-mounted air cylinders ride on the body, not on a limb.
    // Low and short on purpose. The swim pose pitches the body ~66 degrees, which swings
    // anything mounted along the spine into a forward-pointing rod; sitting any higher, the
    // cylinders cleared the shoulder and read as a weapon barrel with the valve as a muzzle.
    const pack = new T.Group()
    pack.position.set(0, 1.04, -0.4)
    for (const side of [-0.17, 0.17]) {
      const bottle = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.56, 12), shellMat)
      bottle.position.set(side, 0, 0)
      const cap = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.12, 10), frameMat)
      cap.position.set(side, 0.33, 0)
      pack.add(bottle, cap)
    }
    const hoseCurve = new T.CatmullRomCurve3([
      new T.Vector3(0.17, 0.33, 0),
      new T.Vector3(0.34, 0.52, 0.1),
      new T.Vector3(0.28, 0.64, 0.32)
    ])
    const hose = new T.Mesh(new T.TubeGeometry(hoseCurve, 10, 0.03, 6, false), hoseMat)
    pack.add(hose)
    figure.add(pack)
  }
}

export function poseSwimmerRig(root, mode, phase, variant = 0.5) {
  const rig = root.userData.rig
  if (!rig) return
  const skew = variant - 0.5
  if (mode === 'float') {
    root.position.set(0, 0, 0)
    root.rotation.set(0.06, 0.28 + skew * 0.9, Math.sin(phase) * 0.08 + skew * 0.16)
    rig.head.rotation.set(Math.sin(phase) * 0.06, Math.cos(phase) * 0.1, 0)
    rig.leftArm.rotation.set(-0.2 + Math.sin(phase) * 0.3, 0, 0.52 + Math.cos(phase) * 0.22)
    rig.rightArm.rotation.set(-0.2 - Math.sin(phase) * 0.3, 0, -0.52 - Math.cos(phase) * 0.22)
    rig.leftLeg.rotation.set(Math.sin(phase * 2) * 0.52, 0, 0.08)
    rig.rightLeg.rotation.set(-Math.sin(phase * 2) * 0.52, 0, -0.08)
    return
  }
  // Horizontal swimming posture facing right (+X) with 3/4 camera angle so face stays legible
  root.position.set(0, 0.42, 0)
  root.rotation.order = 'YXZ'
  root.rotation.set(
    1.16 + Math.sin(phase) * 0.06 + skew * 0.22,
    Math.PI * 0.42 + skew * 0.44,
    Math.cos(phase) * 0.08 + skew * 0.28
  )
  rig.head.rotation.set(-0.78 + Math.sin(phase) * 0.07, -0.22 + skew * 0.3, 0)
  rig.leftArm.rotation.set(-1.55 + Math.sin(phase) * 1.15, 0, 0.24 + Math.cos(phase) * 0.22)
  rig.rightArm.rotation.set(-1.55 - Math.sin(phase) * 1.15, 0, -0.24 - Math.cos(phase) * 0.22)
  rig.leftLeg.rotation.set(0.28 + Math.sin(phase * 2) * 0.62, 0, 0.05)
  rig.rightLeg.rotation.set(0.28 - Math.sin(phase * 2) * 0.62, 0, -0.05)
}

function makeSheetCanvas(width, height) {
  const el = document.createElement('canvas')
  el.width = width
  el.height = height
  return el
}

async function bakeModeSheets(variants, mode, renderer, scene, camera, signal) {
  const { frames, tile } = SWIM_MODES[mode]
  renderer.setSize(tile.w * 2, tile.h * 2, false)
  const sheets = []
  const entries = []

  for (let start = 0; start < variants.length; start += ROWS_PER_SHEET) {
    const rows = Math.min(ROWS_PER_SHEET, variants.length - start)
    const sheet = makeSheetCanvas(frames * tile.w, rows * tile.h)
    const ctx = sheet.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    sheets.push({ canvas: sheet, ctx, rows })
  }

  const holder = new T.Group()
  scene.add(holder)
  for (let i = 0; i < variants.length; i++) {
    signal?.throwIfAborted()
    holder.clear()
    const { figure: look, gear, variant } = variants[i]
    const figure = makeFigure(look, { articulated: true })
    if (mode === 'float') attachSwimRing(figure)
    else attachDiveGear(figure, gear)
    holder.add(figure)

    const sheetIndex = Math.floor(i / ROWS_PER_SHEET)
    const row = i % ROWS_PER_SHEET
    const sheet = sheets[sheetIndex]
    for (let f = 0; f < frames; f++) {
      poseSwimmerRig(figure, mode, (f / frames) * Math.PI * 2, variant)
      renderer.render(scene, camera)
      sheet.ctx.drawImage(renderer.domElement, f * tile.w, row * tile.h, tile.w, tile.h)
    }
    entries.push({ sheetIndex, row, rows: sheet.rows, frames, texture: null })
    if (i % 6 === 5) await new Promise(resolve => setTimeout(resolve, 0))
  }
  scene.remove(holder)

  const textures = sheets.map(({ canvas }) => {
    const tex = new T.CanvasTexture(canvas)
    tex.colorSpace = T.SRGBColorSpace
    tex.minFilter = T.LinearFilter
    tex.magFilter = T.LinearFilter
    tex.generateMipmaps = false
    tex.needsUpdate = true
    return tex
  })
  // Resolved once here so the per-frame lookup can hand back the entry by reference
  // instead of allocating a fresh {texture, ...slot} object for every swimmer every frame.
  for (const entry of entries) entry.texture = textures[entry.sheetIndex]
  return { textures, entries }
}

export function partitionSwimmerVariants(contributors, claims) {
  const swimVariants = []
  const floatVariants = []
  const swimKeys = new Map()
  const floatKeys = new Map()
  const memberSwimIndex = new Array(contributors.length).fill(-1)
  const memberFloatIndex = new Array(contributors.length).fill(-1)
  const topRanked = topRankedIndexes(contributors)

  for (let i = 0; i < contributors.length; i++) {
    const member = contributors[i]
    const claimed = claims ? claimForMember(claims, member) : null
    const fig = claimed || presetLooks[spriteIndex(member.login, i)]
    const lookKey = claimed ? 'c:' + JSON.stringify(claimed) : 'p:' + spriteIndex(member.login, i)
    const tier = tierForCount(member.count).id
    if (tier === 0) {
      if (!floatKeys.has(lookKey)) {
        floatKeys.set(lookKey, floatVariants.length)
        floatVariants.push({ figure: fig, gear: GEAR_SNORKEL, variant: hashFraction(`${member.login}:pose`) })
      }
      memberFloatIndex[i] = floatKeys.get(lookKey)
    } else {
      // One outfit costs at most two baked rows however deep it swims, plus a third only
      // for the handful of top-ranked contributors who wear the helmet.
      const gear = gearClassFor(tier, topRanked.has(i))
      const key = `${lookKey}:g${gear}`
      if (!swimKeys.has(key)) {
        swimKeys.set(key, swimVariants.length)
        swimVariants.push({ figure: fig, gear, variant: hashFraction(`${member.login}:pose`) })
      }
      memberSwimIndex[i] = swimKeys.get(key)
    }
  }
  return { swimVariants, floatVariants, memberSwimIndex, memberFloatIndex }
}

export async function createAquariumSwimAtlas(base, contributors, claims, signal) {
  const { swimVariants, floatVariants, memberSwimIndex, memberFloatIndex } =
    partitionSwimmerVariants(contributors, claims)

  await loadParts(base, [...swimVariants, ...floatVariants].map(entry => entry.figure))
  signal?.throwIfAborted()

  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  try {
    renderer.setClearColor(0, 0)
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    const scene = new T.Scene()
    lightScene(scene)

    const bakeCamera = mode => {
      const { half, position, target } = SWIM_MODES[mode].camera
      const { w, h } = SWIM_MODES[mode].tile
      const side = half * w / h
      const cam = new T.OrthographicCamera(-side, side, half, -half, 0.1, 20)
      cam.position.set(...position)
      cam.lookAt(...target)
      return cam
    }

    const empty = { textures: [], entries: [] }
    const bake = (variants, mode) => variants.length
      ? bakeModeSheets(variants, mode, renderer, scene, bakeCamera(mode), signal)
      : empty
    const swim = await bake(swimVariants, 'swim')
    const float = await bake(floatVariants, 'float')

    const byMode = {
      swim: { entries: swim.entries, member: memberSwimIndex },
      float: { entries: float.entries, member: memberFloatIndex }
    }
    return {
      entryFor(index, mode) {
        const lane = byMode[mode]
        if (!lane) return null
        const idx = lane.member[index]
        return idx >= 0 ? lane.entries[idx] : null
      },
      dispose() {
        for (const t of [...swim.textures, ...float.textures]) t.dispose()
      }
    }
  } finally {
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
