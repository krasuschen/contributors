import * as T from 'three'
import { makeFigure, makeVinylMaterial } from './figurine.js'
import { buildFormationSlots, formationBounds, formationTier, pickFormationLetter, PLAZA_CAPACITY, resolveFormationLabel } from './plaza-formation.js'
import { createPlazaSnake, DIRECTIONS, gridToWorld, SNAKE_GRID } from './plaza-snake.js'

const shadowSize = 32
const shadowPixels = new Uint8Array(shadowSize * shadowSize * 4)
for (let i = 0; i < shadowSize * shadowSize; i++) {
  const x = (i % shadowSize + 0.5) / shadowSize * 2 - 1
  const y = (Math.floor(i / shadowSize) + 0.5) / shadowSize * 2 - 1
  const opacity = Math.round(255 * Math.max(0, 1 - x * x - y * y) ** 1.7)
  shadowPixels.set([opacity, opacity, opacity, 255], i * 4)
}
const shadowTexture = new T.DataTexture(shadowPixels, shadowSize, shadowSize)
shadowTexture.magFilter = T.LinearFilter
shadowTexture.minFilter = T.LinearFilter
shadowTexture.needsUpdate = true

export function visiblePlazaEntries(entries, focusedLogin) {
  const visible = entries.slice(0, PLAZA_CAPACITY)
  const focused = entries.find(entry => entry.login === focusedLogin)
  if (focused) {
    const index = visible.indexOf(focused)
    if (index > 0) [visible[0], visible[index]] = [focused, visible[0]]
    if (index === -1) {
      visible.pop()
      visible.unshift(focused)
    }
  }
  return visible
}

export function contactShadow(color, opacity) {
  return new T.MeshBasicMaterial({ color, opacity, alphaMap: shadowTexture, transparent: true, depthWrite: false })
}

export function seeded(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}


export function lightScene(scene, lower = 0xb0b6ee) {
  scene.add(new T.HemisphereLight(0xfff5eb, lower, 1.82))
  const key = new T.DirectionalLight(0xffefe4, 2.5)
  key.position.set(-3.5, 6, 5)
  const fill = new T.DirectionalLight(0xdce7ff, 0.84)
  fill.position.set(4, 2, 5)
  const rim = new T.DirectionalLight(0xb6cdff, 1.6)
  rim.position.set(3, 4.5, -5)
  scene.add(key, fill, rim)
}

export function mountRenderer(node, scene, camera, onSize) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  renderer.domElement.setAttribute('aria-hidden', 'true')
  node.prepend(renderer.domElement)
  const render = () => renderer.render(scene, camera)
  function resize() {
    if (!node.clientWidth || !node.clientHeight) return
    renderer.setSize(node.clientWidth, node.clientHeight, false)
    onSize(node.clientWidth, node.clientHeight)
    render()
  }
  new ResizeObserver(resize).observe(node)
  resize()
  return { renderer, render }
}

export function framePlazaCamera(camera, bounds, width, height, bottomInset = 0) {
  const aspect = width / height
  const topPadding = height * 0.15
  const bottomPadding = Math.max(topPadding, bottomInset)
  const verticalFraction = 1 - (topPadding + bottomPadding) / height
  const halfHeight = Math.max((bounds.max.y - bounds.min.y) / (2 * verticalFraction), (bounds.max.x - bounds.min.x) / (1.78 * aspect))
  const x = (bounds.max.x + bounds.min.x) / 2
  const y = (bounds.max.y + bounds.min.y) / 2 + halfHeight * (topPadding - bottomPadding) / height
  camera.left = x - halfHeight * aspect
  camera.right = x + halfHeight * aspect
  camera.top = y + halfHeight
  camera.bottom = y - halfHeight
  camera.updateProjectionMatrix()
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2
}

function lerp(a, b, t) {
  return a + (b - a) * t
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI
  if (diff < -Math.PI) diff += Math.PI * 2
  return a + diff * t
}

function buildDynamicBatch(models) {
  const pool = new Map()
  const actorParts = models.map(() => [])

  models.forEach((model, actorIndex) => {
    model.updateMatrixWorld(true)
    model.traverse(child => {
      if (!child.isMesh) return
      let bucket = pool.get(child.geometry)
      if (!bucket) {
        bucket = []
        pool.set(child.geometry, bucket)
      }
      const instanceId = bucket.length
      const localMatrix = child.matrixWorld.clone()
      const baseColor = child.material.color.clone()
      bucket.push({ color: baseColor, localMatrix })
      actorParts[actorIndex].push({ geometry: child.geometry, instanceId, localMatrix, baseColor })
    })
  })

  const group = new T.Group()
  const material = makeVinylMaterial(0xffffff)
  const meshes = new Map()
  for (const [geometry, items] of pool) {
    const instanced = new T.InstancedMesh(geometry, material, items.length)
    instanced.frustumCulled = false
    items.forEach((item, index) => {
      instanced.setMatrixAt(index, item.localMatrix)
      instanced.setColorAt(index, item.color)
    })
    instanced.instanceMatrix.needsUpdate = true
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true
    group.add(instanced)
    meshes.set(geometry, instanced)
  }

  const actorRefs = actorParts.map(parts => parts.map(part => ({
    instanced: meshes.get(part.geometry),
    instanceId: part.instanceId,
    localMatrix: part.localMatrix,
    baseColor: part.baseColor
  })))

  return { group, meshes: [...meshes.values()], material, actorRefs }
}

function createArenaOverlay(grid) {
  const group = new T.Group()
  const width = grid.cols * grid.cellSize
  const depth = grid.rows * grid.cellSize
  const halfW = width / 2
  const halfD = depth / 2

  const gridPoints = []
  for (let c = 0; c <= grid.cols; c++) {
    const x = -halfW + c * grid.cellSize
    gridPoints.push(x, 0.02, -halfD, x, 0.02, halfD)
  }
  for (let r = 0; r <= grid.rows; r++) {
    const z = -halfD + r * grid.cellSize
    gridPoints.push(-halfW, 0.02, z, halfW, 0.02, z)
  }
  const gridGeo = new T.BufferGeometry()
  gridGeo.setAttribute('position', new T.Float32BufferAttribute(gridPoints, 3))
  const gridMat = new T.LineBasicMaterial({ color: 0x9bb3ff, transparent: true, opacity: 0 })
  const gridLines = new T.LineSegments(gridGeo, gridMat)
  group.add(gridLines)

  const wallHeight = 0.56
  const wallThickness = 0.22
  const wallMat = new T.MeshStandardMaterial({
    color: 0x99b8ff,
    emissive: 0x3b66ff,
    emissiveIntensity: 0.75,
    roughness: 0.35,
    transparent: true,
    opacity: 0
  })
  const north = new T.Mesh(new T.BoxGeometry(width + wallThickness * 2, wallHeight, wallThickness), wallMat)
  north.position.set(0, wallHeight / 2, -halfD - wallThickness / 2)
  const south = new T.Mesh(new T.BoxGeometry(width + wallThickness * 2, wallHeight, wallThickness), wallMat)
  south.position.set(0, wallHeight / 2, halfD + wallThickness / 2)
  const west = new T.Mesh(new T.BoxGeometry(wallThickness, wallHeight, depth), wallMat)
  west.position.set(-halfW - wallThickness / 2, wallHeight / 2, 0)
  const east = new T.Mesh(new T.BoxGeometry(wallThickness, wallHeight, depth), wallMat)
  east.position.set(halfW + wallThickness / 2, wallHeight / 2, 0)
  group.add(north, south, west, east)

  group.visible = false
  return {
    group,
    setOpacity(value, tone = 'normal') {
      group.visible = value > 0.01
      gridMat.opacity = value * 0.22
      wallMat.opacity = value * 0.92
      if (tone === 'danger' || tone === true) {
        wallMat.color.setHex(0xff7b9c)
        wallMat.emissive.setHex(0xe32652)
      } else if (tone === 'victory') {
        wallMat.color.setHex(0xffffff)
        wallMat.emissive.setHex(0x0033ff)
      } else {
        wallMat.color.setHex(0x99b8ff)
        wallMat.emissive.setHex(0x3b66ff)
      }
    }
  }
}

// Dify-branded blue-and-white portal gate: rounded glowing archway, energy aperture, and floating Dify blue dot.
function createGoalPortal() {
  const group = new T.Group()
  const difyBlue = 0x0033ff
  const pureWhite = 0xffffff
  const iceBlue = 0xcfe0ff

  // Ground aperture rings (white rim + Dify blue core + soft glowing floor entry).
  const outerRing = new T.Mesh(
    new T.RingGeometry(0.92, 1.24, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: pureWhite, side: T.DoubleSide, transparent: true, opacity: 0.96 })
  )
  outerRing.position.y = 0.045
  const blueRing = new T.Mesh(
    new T.RingGeometry(0.68, 0.92, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: difyBlue, side: T.DoubleSide, transparent: true, opacity: 0.95 })
  )
  blueRing.position.y = 0.04
  const innerDisc = new T.Mesh(
    new T.CircleGeometry(0.68, 36).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: iceBlue, side: T.DoubleSide, transparent: true, opacity: 0.55 })
  )
  innerDisc.position.y = 0.035

  // Standing Dify blue-white arch gate ("portal opening" to drive the train into).
  const whiteFrameMat = new T.MeshStandardMaterial({
    color: pureWhite,
    emissive: 0xbfd4ff,
    emissiveIntensity: 0.45,
    roughness: 0.25
  })
  const blueAccentMat = new T.MeshStandardMaterial({
    color: difyBlue,
    emissive: difyBlue,
    emissiveIntensity: 0.72,
    roughness: 0.25
  })

  const pillarGeo = new T.CylinderGeometry(0.15, 0.17, 2.2, 16)
  const leftPillar = new T.Mesh(pillarGeo, whiteFrameMat)
  leftPillar.position.set(-0.92, 1.1, 0)
  const rightPillar = new T.Mesh(pillarGeo, whiteFrameMat)
  rightPillar.position.set(0.92, 1.1, 0)

  const arch = new T.Mesh(new T.TorusGeometry(0.92, 0.155, 14, 32, Math.PI), whiteFrameMat)
  arch.position.set(0, 2.2, 0)
  const innerArch = new T.Mesh(new T.TorusGeometry(0.76, 0.075, 12, 32, Math.PI), blueAccentMat)
  innerArch.position.set(0, 2.2, 0)

  // Translucent blue-white portal curtain inside the opening.
  const curtainShape = new T.Shape()
  curtainShape.moveTo(-0.76, 0)
  curtainShape.lineTo(-0.76, 2.2)
  curtainShape.absarc(0, 2.2, 0.76, Math.PI, 0, true)
  curtainShape.lineTo(0.76, 0)
  curtainShape.closePath()
  const curtainMat = new T.MeshBasicMaterial({
    color: 0x6ea8ff,
    transparent: true,
    opacity: 0.34,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending
  })
  const curtain = new T.Mesh(new T.ShapeGeometry(curtainShape, 24), curtainMat)
  curtain.position.y = 0.04

  // Floating Dify signature blue-and-white pixel mark above the arch (nod to Dify's iconic blue dot).
  const crest = new T.Group()
  const crestCore = new T.Mesh(new T.BoxGeometry(0.42, 0.42, 0.42), blueAccentMat)
  const crestHalo = new T.Mesh(
    new T.TorusGeometry(0.42, 0.055, 10, 28),
    new T.MeshBasicMaterial({ color: pureWhite, transparent: true, opacity: 0.92 })
  )
  crest.add(crestCore, crestHalo)
  crest.position.set(0, 3.85, 0)

  group.add(innerDisc, blueRing, outerRing, leftPillar, rightPillar, arch, innerArch, curtain, crest)
  group.visible = false
  return {
    group,
    update(goal, time, visible) {
      group.visible = Boolean(visible && goal)
      if (!group.visible) return
      const pos = gridToWorld(goal.gx, goal.gy, SNAKE_GRID)
      group.position.set(pos.x, 0, pos.z)
      const pulse = 1 + Math.sin(time * 4.8) * 0.08
      outerRing.scale.setScalar(pulse)
      curtainMat.opacity = 0.28 + Math.sin(time * 4.2) * 0.1
      crest.position.y = 3.85 + Math.sin(time * 4.0) * 0.22
      crest.rotation.y = time * 2.2
      crestHalo.rotation.x = time * 1.6
    }
  }
}

export function createPlaza(node, callbacks = {}) {
  const letter = pickFormationLetter()
  const scene = new T.Scene()
  scene.fog = new T.Fog(0x303d9c, 36, 102)
  lightScene(scene, 0x8193ee)

  const camera = new T.PerspectiveCamera(41, 1, 0.5, 420)
  const crowd = new T.Group()
  const shadowGeo = new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
  const shadow = new T.InstancedMesh(shadowGeo, contactShadow(0x14186d, 0.48), PLAZA_CAPACITY)
  shadow.count = 0
  shadow.frustumCulled = false

  // Glowing bleacher step tops (Tier 2) and choreography floor tiles (Tier 3) that frame the DIFY silhouette.
  const padGeo = new T.BoxGeometry(1, 1, 1)
  const padMat = new T.MeshStandardMaterial({
    color: 0xd8e6ff,
    emissive: 0x4b74ff,
    emissiveIntensity: 0.48,
    roughness: 0.35,
    transparent: true,
    opacity: 0.62
  })
  const stagePads = new T.InstancedMesh(padGeo, padMat, PLAZA_CAPACITY)
  stagePads.count = 0
  stagePads.visible = false
  stagePads.frustumCulled = false

  // Grounded translucent crystal pillars supporting the 5-tier bleacher steps (Tier 2).
  const pillarMat = new T.MeshStandardMaterial({
    color: 0x9bb8ff,
    emissive: 0x2c48c8,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    transparent: true,
    opacity: 0.24,
    depthWrite: false
  })
  const stagePillars = new T.InstancedMesh(padGeo, pillarMat, PLAZA_CAPACITY)
  stagePillars.count = 0
  stagePillars.visible = false
  stagePillars.frustumCulled = false

  const spotlight = new T.Mesh(
    new T.RingGeometry(0.76, 1.04, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffe484, side: T.DoubleSide, transparent: true, opacity: 0.95 })
  )
  spotlight.visible = false

  // Soft vertical spotlight beam so a highlighted contributor stands out instantly in a 100+ crowd.
  const beamGeo = new T.CylinderGeometry(0.55, 1.08, 7.2, 24, 1, true)
  beamGeo.translate(0, 3.6, 0)
  const beamMat = new T.MeshBasicMaterial({
    color: 0xffe999,
    transparent: true,
    opacity: 0.22,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending
  })
  const spotlightBeam = new T.Mesh(beamGeo, beamMat)
  spotlightBeam.visible = false

  const beaconMat = new T.MeshStandardMaterial({
    color: 0xffe066,
    emissive: 0xff9f1c,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    transparent: true,
    opacity: 1
  })
  const beacon = new T.Mesh(new T.OctahedronGeometry(0.46, 0), beaconMat)
  beacon.scale.set(0.78, 1.25, 0.78)
  beacon.renderOrder = 12
  beacon.visible = false

  const arrowShape = new T.Shape()
  arrowShape.moveTo(0, 0.52)
  arrowShape.lineTo(0.36, -0.22)
  arrowShape.lineTo(0, -0.06)
  arrowShape.lineTo(-0.36, -0.22)
  arrowShape.closePath()
  const arrowGeo = new T.ShapeGeometry(arrowShape).rotateX(Math.PI / 2)
  const headArrow = new T.Mesh(arrowGeo, new T.MeshBasicMaterial({ color: 0xffe066, side: T.DoubleSide }))
  headArrow.visible = false

  const focusedHero = new T.Group()
  focusedHero.visible = false
  spotlightBeam.renderOrder = 2
  const arena = createArenaOverlay(SNAKE_GRID)
  const goalPortal = createGoalPortal()
  scene.add(arena.group, goalPortal.group, stagePillars, stagePads, crowd, shadow, spotlight, spotlightBeam, focusedHero, beacon, headArrow)

  let viewportWidth = 1
  let viewportHeight = 1
  let activeBatch = null
  let displayEntries = []
  let formationSlots = []
  let focusedIndex = -1
  let focusDim = 0
  let lastColorDim = -1
  let lastColorFocus = -2
  let mode = 'formation' // 'formation' | 'scattering' | 'playing' | 'gameover' | 'returning'
  let transitionProgress = 0
  let transitionStarts = []
  let snakeEngine = null
  let lastCaughtLogin = ''
  let lastHudEmit = 0
  let animTime = 0
  let rafId = 0
  let lastFrameTs = 0
  const reducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)').matches : false

  const actorStates = []
  const tempPos = new T.Vector3()
  const tempEuler = new T.Euler(0, 0, 0, 'YXZ')
  const tempQuat = new T.Quaternion()
  const tempScale = new T.Vector3()
  const actorMatrix = new T.Matrix4()
  const combinedMatrix = new T.Matrix4()
  const shadowMatrix = new T.Matrix4()
  const cameraPos = new T.Vector3()
  const cameraLook = new T.Vector3()
  const targetCamPos = new T.Vector3()
  const targetCamLook = new T.Vector3()
  const projectVec = new T.Vector3()
  const dimTint = new T.Color(0x2a368a)
  const tempColor = new T.Color()
  const hiddenMatrix = new T.Matrix4().makeScale(0, 0, 0)

  const singleCamDir = new T.Vector3(0.24, 0.62, 0.75).normalize()
  // Gentle 8-degree horizontal angle reveals the 3D thickness of the grounded crystal bleacher pillars.
  const bleacherCamDir = new T.Vector3(0.14, 0.36, 0.92).normalize()
  const choreoCamDir = new T.Vector3(0, 0.78, 0.62).normalize()
  const gameCamDir = new T.Vector3(0, 0.82, 0.57).normalize()
  let hasCameraPosition = false

  function formationCamera(narrow) {
    const tier = formationTier(displayEntries.length)
    const aspect = viewportWidth / Math.max(1, viewportHeight)
    const bounds = formationBounds(formationSlots)

    let fov
    let dir
    let halfW
    let projectedHalfV
    let lookX = bounds.centerX
    let lookY = bounds.maxY * 0.36
    let lookZ = bounds.centerZ + 0.35

    if (tier === 'bleachers') {
      // Tier 2 (38..86): Telephoto low-distortion stadium front view looking at 5 rising bleacher tiers.
      fov = narrow ? 24 : 20
      dir = bleacherCamDir
      halfW = bounds.spanX * 0.5 + 1.0
      const halfY = bounds.maxY * 0.5 + 0.6
      projectedHalfV = halfY * 0.94 + bounds.spanZ * 0.17
      lookY = bounds.maxY * 0.48
      lookZ = bounds.centerZ
    } else if (tier === 'choreography') {
      // Tier 3 (>= 87): Telephoto high-oblique aerial view paired with upward-tilted heads so every face greets the camera.
      fov = narrow ? 22 : 18
      dir = choreoCamDir
      halfW = bounds.spanX * 0.5 + 1.0
      projectedHalfV = (bounds.spanZ * 0.5 + 1.0) * 0.78 + bounds.maxY * 0.62
      lookY = bounds.maxY * 0.26
      lookZ = bounds.centerZ + 0.45
    } else {
      // Tier 1 (< 38): Classic oblique 3D vinyl collectible view for single italic stacked letter.
      fov = narrow ? 44 : 40
      dir = singleCamDir
      halfW = bounds.spanX * 0.5 + 1.1
      projectedHalfV = (bounds.spanZ * 0.5 + 1.1) * 0.66 + bounds.maxY * 0.44
      lookX = bounds.centerX + 0.15
      lookY = bounds.maxY * 0.26
      lookZ = bounds.centerZ + 0.65
    }

    const tanV = Math.tan((fov * Math.PI) / 360)
    const tanH = tanV * Math.max(0.65, aspect)
    const distX = (halfW * 1.14) / tanH
    const distY = (projectedHalfV * 1.2) / tanV
    let dist = Math.max(tier === 'single' ? 15.5 : 32, distX, distY)

    // Gently focus toward the highlighted contributor so they stand out in any crowd size.
    if (mode === 'formation' && focusedIndex >= 0 && formationSlots[focusedIndex]) {
      const slot = formationSlots[focusedIndex]
      const focusWeight = tier === 'single' ? 0.25 : 0.45
      lookX = lerp(lookX, slot.x, focusWeight)
      lookY = lerp(lookY, slot.y + 1.5, focusWeight * 0.8)
      lookZ = lerp(lookZ, slot.z, focusWeight)
      dist *= tier === 'single' ? 0.9 : 0.74
    }

    const look = new T.Vector3(lookX, lookY, lookZ)
    const pos = look.clone().addScaledVector(dir, dist)
    return { pos, look, fov, dist }
  }

  function gameCamera(narrow) {
    const fov = narrow ? 47 : 44
    const aspect = viewportWidth / Math.max(1, viewportHeight)
    const tanV = Math.tan((fov * Math.PI) / 360)
    const tanH = tanV * Math.max(0.65, aspect)
    const hasSpectators = (snakeEngine?.getSnapshot().spectatorCount || 0) > 0
    const pad = hasSpectators ? 3.8 : 1.4
    const halfW = (SNAKE_GRID.cols * SNAKE_GRID.cellSize) * 0.5 + pad
    const halfD = (SNAKE_GRID.rows * SNAKE_GRID.cellSize) * 0.5 + pad
    const dist = Math.max((halfW * 1.08) / tanH, (halfD * 1.14) / tanV, 33)
    const look = new T.Vector3(0, 0, 0.85)
    const pos = look.clone().addScaledVector(gameCamDir, dist)
    return { pos, look, fov, dist }
  }

  function syncCamera(immediate = false, dt = 0.016) {
    const narrow = viewportWidth < 520
    const useGame = mode === 'scattering' || mode === 'playing' || mode === 'gameover' || mode === 'victory'
    const goal = useGame ? gameCamera(narrow) : formationCamera(narrow)
    targetCamPos.copy(goal.pos)
    targetCamLook.copy(goal.look)
    if (immediate || !hasCameraPosition) {
      cameraPos.copy(targetCamPos)
      cameraLook.copy(targetCamLook)
      camera.fov = goal.fov
      hasCameraPosition = true
    } else {
      const rate = 1 - Math.exp(-6.5 * dt)
      cameraPos.lerp(targetCamPos, rate)
      cameraLook.lerp(targetCamLook, rate)
      camera.fov = lerp(camera.fov, goal.fov, rate)
    }
    camera.aspect = viewportWidth / Math.max(1, viewportHeight)
    camera.position.copy(cameraPos)
    camera.lookAt(cameraLook)
    camera.updateProjectionMatrix()
    const currentDist = cameraPos.distanceTo(cameraLook)
    scene.fog.near = Math.max(28, currentDist * 1.25)
    scene.fog.far = Math.max(120, currentDist * 3.4)
  }

  function frame(width, height) {
    viewportWidth = width
    viewportHeight = height
    syncCamera(true)
  }

  const { renderer, render } = mountRenderer(node, scene, camera, frame)

  function emitState(force = false) {
    if (!callbacks.onStateChange) return
    const now = performance.now()
    if (!force && now - lastHudEmit < 90) return
    lastHudEmit = now
    const snap = snakeEngine?.getSnapshot()
    const focused = focusedIndex >= 0 ? displayEntries[focusedIndex] : null
    callbacks.onStateChange({
      letter: resolveFormationLabel(letter, displayEntries.length),
      mode,
      focusedLogin: focused?.login || null,
      elapsed: snap?.elapsed || 0,
      length: snap?.length || (focused ? 1 : 0),
      caughtCount: snap?.caughtCount || 0,
      remainingFree: snap?.remainingFree ?? Math.max(0, displayEntries.length - 1),
      spectatorCount: snap?.spectatorCount || 0,
      hasGoal: Boolean(snap?.goal),
      endReason: snap?.endReason || null,
      roamingActive: snap ? Number.isFinite(snap.roamInterval) : false,
      lastCaughtLogin
    })
  }

  function disposeBatch() {
    if (!activeBatch) return
    activeBatch.meshes.forEach(mesh => mesh.dispose())
    activeBatch.material.dispose()
    crowd.remove(activeBatch.group)
    activeBatch = null
  }

  function updateStagePads() {
    let padCount = 0
    let pillarCount = 0
    for (let i = 0; i < formationSlots.length; i++) {
      const slot = formationSlots[i]
      if (!slot.hasPad || !slot.padSize) continue
      const [pw, ph, pd] = slot.padSize
      shadowMatrix.makeScale(pw, ph, pd)
      shadowMatrix.setPosition(slot.x, slot.y - ph * 0.5, slot.z)
      stagePads.setMatrixAt(padCount++, shadowMatrix)

      if (slot.padGrounded) {
        const pillarHeight = slot.y - ph
        if (pillarHeight > 0.04) {
          shadowMatrix.makeScale(pw * 0.96, pillarHeight, pd * 0.94)
          shadowMatrix.setPosition(slot.x, pillarHeight * 0.5, slot.z)
          stagePillars.setMatrixAt(pillarCount++, shadowMatrix)
        }
      }
    }
    stagePads.count = padCount
    stagePads.instanceMatrix.needsUpdate = true
    stagePads.visible = padCount > 0 && mode === 'formation'

    stagePillars.count = pillarCount
    stagePillars.instanceMatrix.needsUpdate = true
    stagePillars.visible = pillarCount > 0 && mode === 'formation'
  }

  function disposeFocusedHero() {
    focusedHero.traverse(child => {
      if (child.isMesh) child.material?.dispose()
    })
    focusedHero.clear()
    focusedHero.visible = false
  }

  function rebuildFocusedHero() {
    disposeFocusedHero()
    if (focusedIndex < 0 || !displayEntries[focusedIndex]) return
    const slot = formationSlots[focusedIndex]
    const heroModel = makeFigure(displayEntries[focusedIndex].figure, { pose: 'cheer', headPitch: slot?.headPitch || 0 })
    // Place the focused hero in the transparent pass at high renderOrder with full opacity + depthWrite,
    // so it always renders cleanly ABOVE the faded crowd (which has depthWrite = false) without any haze/occlusion,
    // while keeping crisp self-occlusion across the hero's own head, body, and accessories.
    heroModel.traverse(child => {
      if (!child.isMesh) return
      const mat = child.material.clone()
      mat.transparent = true
      mat.opacity = 1
      mat.depthWrite = true
      mat.depthTest = true
      child.material = mat
      child.renderOrder = 10
    })
    focusedHero.add(heroModel)
  }

  function applySpotlightDimming() {
    if (!activeBatch) return
    const dimming = focusDim > 0.01 && focusedIndex >= 0 && mode === 'formation'
    const mat = activeBatch.material
    const targetOpacity = dimming ? lerp(1, 0.22, focusDim) : 1
    if (mat.transparent !== dimming || mat.depthWrite !== !dimming) {
      mat.transparent = dimming
      mat.depthWrite = !dimming
      mat.needsUpdate = true
    }
    mat.opacity = targetOpacity
    for (const mesh of activeBatch.meshes) mesh.renderOrder = dimming ? 1 : 0

    // Recompute per-instance tinted colors only when dim level or focused target actually changes.
    if (Math.abs(focusDim - lastColorDim) < 0.008 && focusedIndex === lastColorFocus) return
    lastColorDim = focusDim
    lastColorFocus = focusedIndex

    const refs = activeBatch.actorRefs
    const heroState = focusedIndex >= 0 ? actorStates[focusedIndex] : null
    const heroCamDistSq = heroState
      ? (heroState.x - cameraPos.x) ** 2 + (heroState.y - cameraPos.y) ** 2 + (heroState.z - cameraPos.z) ** 2
      : Infinity

    for (let i = 0; i < refs.length; i++) {
      const parts = refs[i]
      if (!dimming || i === focusedIndex) {
        for (let p = 0; p < parts.length; p++) {
          const ref = parts[p]
          ref.instanced.setColorAt(ref.instanceId, ref.baseColor)
        }
        continue
      }
      const st = actorStates[i]
      const distSq = st ? (st.x - cameraPos.x) ** 2 + (st.y - cameraPos.y) ** 2 + (st.z - cameraPos.z) ** 2 : Infinity
      // Figures standing in front of the highlighted contributor fade even further so they never obscure the hero.
      const inFront = distSq < heroCamDistSq + 1.5
      const tintStrength = (inFront ? 0.78 : 0.56) * focusDim
      for (let p = 0; p < parts.length; p++) {
        const ref = parts[p]
        tempColor.copy(ref.baseColor).lerp(dimTint, tintStrength)
        ref.instanced.setColorAt(ref.instanceId, tempColor)
      }
    }
    for (const mesh of activeBatch.meshes) {
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  function writeTransforms() {
    if (!activeBatch) return
    const useHeroOverlay = focusDim > 0.01 && focusedIndex >= 0 && mode === 'formation' && focusedHero.children.length > 0
    const refs = activeBatch.actorRefs
    for (let i = 0; i < actorStates.length; i++) {
      const st = actorStates[i]
      const parts = refs[i]
      if (useHeroOverlay && i === focusedIndex) {
        for (let p = 0; p < parts.length; p++) {
          const ref = parts[p]
          ref.instanced.setMatrixAt(ref.instanceId, hiddenMatrix)
        }
        focusedHero.position.set(st.x, st.y + st.hop, st.z)
        focusedHero.rotation.set(st.tiltX, st.yaw, st.tiltZ)
        focusedHero.scale.setScalar(st.scale * 1.04)
        focusedHero.visible = true
      } else {
        tempPos.set(st.x, st.y + st.hop, st.z)
        tempEuler.set(st.tiltX, st.yaw, st.tiltZ)
        tempQuat.setFromEuler(tempEuler)
        tempScale.setScalar(st.scale)
        actorMatrix.compose(tempPos, tempQuat, tempScale)

        for (let p = 0; p < parts.length; p++) {
          const ref = parts[p]
          combinedMatrix.multiplyMatrices(actorMatrix, ref.localMatrix)
          ref.instanced.setMatrixAt(ref.instanceId, combinedMatrix)
        }
      }

      const slot = formationSlots[i]
      const onBleacher = mode === 'formation' && slot?.tier === 'bleachers'
      const shadowY = onBleacher ? Math.max(0.012, st.y - 0.006) : 0.012
      const elevation = onBleacher ? Math.max(0, st.hop) : Math.max(0, st.y + st.hop - 0.02)
      const shadowScale = onBleacher && !slot.hasPad ? 0 : Math.max(0.45, st.scale * (1 - elevation * 0.12))
      shadowMatrix.makeScale(1.08 * shadowScale, 1, 0.82 * shadowScale)
      shadowMatrix.setPosition(st.x, shadowY, st.z)
      shadow.setMatrixAt(i, shadowMatrix)
    }

    if (!useHeroOverlay) focusedHero.visible = false
    applySpotlightDimming()

    const showStage = mode === 'formation' || mode === 'returning'
    const returnFade = mode === 'returning' ? transitionProgress : 1
    stagePads.visible = stagePads.count > 0 && showStage
    if (stagePads.visible) {
      const padDimming = focusDim > 0.01 && mode === 'formation'
      if (padMat.depthWrite !== !padDimming) {
        padMat.depthWrite = !padDimming
        padMat.needsUpdate = true
      }
      stagePads.renderOrder = padDimming ? 0 : 0
      padMat.opacity = lerp(0.62, 0.16, focusDim) * returnFade
    }
    stagePillars.visible = stagePillars.count > 0 && showStage
    if (stagePillars.visible) {
      pillarMat.opacity = lerp(0.24, 0.06, focusDim) * returnFade
    }

    const showGoal = (mode === 'scattering' || mode === 'playing' || mode === 'victory') && Boolean(snakeEngine)
    goalPortal.update(showGoal ? snakeEngine.getSnapshot().goal : null, animTime, showGoal)

    for (const mesh of activeBatch.meshes) mesh.instanceMatrix.needsUpdate = true
    shadow.count = actorStates.length
    shadow.instanceMatrix.needsUpdate = true
    shadow.computeBoundingSphere()

    if (focusedIndex >= 0 && actorStates[focusedIndex]) {
      const target = actorStates[focusedIndex]
      const ringY = mode === 'formation' ? Math.max(0.018, target.y - 0.01) : 0.03
      spotlight.position.set(target.x, ringY, target.z)
      spotlight.scale.setScalar(mode === 'playing' ? 1.15 : 1.12)
      spotlight.visible = true

      spotlightBeam.position.set(target.x, ringY, target.z)
      spotlightBeam.visible = mode === 'formation' && focusDim > 0.05
      beamMat.opacity = (0.24 + Math.sin(animTime * 3.4) * 0.05) * focusDim

      beacon.position.set(target.x, target.y + target.hop + 4.25 * target.scale + Math.sin(animTime * 4.5) * 0.18, target.z)
      beacon.rotation.y = animTime * 2.2
      beacon.visible = true

      if (mode === 'playing' && snakeEngine) {
        const dir = DIRECTIONS[snakeEngine.getSnapshot().direction]
        headArrow.position.set(target.x + dir.dx * 1.12, 0.06, target.z + dir.dy * 1.12)
        headArrow.rotation.y = dir.yaw
        headArrow.visible = true
      } else {
        headArrow.visible = false
      }
    } else {
      spotlight.visible = false
      spotlightBeam.visible = false
      beacon.visible = false
      headArrow.visible = false
    }
  }

  function applyFormationInstant() {
    for (let i = 0; i < formationSlots.length; i++) {
      const slot = formationSlots[i]
      const selected = i === focusedIndex
      actorStates[i] = {
        x: slot.x,
        y: slot.y,
        z: slot.z,
        yaw: selected ? 0.08 : slot.rotationY,
        tiltX: slot.tiltX || 0,
        tiltZ: slot.tiltZ,
        scale: slot.scale * (selected ? 1.14 : 1),
        hop: 0
      }
    }
    arena.setOpacity(0, false)
    writeTransforms()
    render()
  }

  function updateFormationIdle(dt) {
    animTime += dt
    for (let i = 0; i < formationSlots.length; i++) {
      const slot = formationSlots[i]
      const st = actorStates[i]
      const selected = i === focusedIndex
      st.x = slot.x
      st.y = slot.y
      st.z = slot.z
      st.yaw = selected ? 0.08 : slot.rotationY
      st.scale = slot.scale * (selected ? 1.14 : 1)
      if (!reducedMotion) {
        const wave = Math.sin(animTime * 2.3 + slot.col * 0.65 + slot.row * 0.45)
        st.tiltZ = slot.tiltZ + (slot.layer > 0 ? wave * 0.045 : wave * 0.015)
        st.tiltX = slot.tiltX || 0
        st.hop = selected ? Math.abs(Math.sin(animTime * 4.2)) * 0.18 : 0
      } else {
        st.tiltZ = slot.tiltZ
        st.tiltX = slot.tiltX || 0
        st.hop = 0
      }
    }
  }

  function captureStarts() {
    transitionStarts = actorStates.map(st => ({
      x: st.x,
      y: st.y,
      z: st.z,
      yaw: st.yaw,
      tiltZ: st.tiltZ,
      scale: st.scale
    }))
  }

  function updateScattering(dt) {
    const duration = reducedMotion ? 0.15 : 0.65
    transitionProgress = Math.min(1, transitionProgress + dt / duration)
    const t = easeOutCubic(transitionProgress)
    const snap = snakeEngine.getSnapshot()

    for (let i = 0; i < actorStates.length; i++) {
      const start = transitionStarts[i]
      const actor = snap.actors[i]
      const dest = actor.role === 'spectator'
        ? { x: actor.wx, z: actor.wz }
        : gridToWorld(actor.gx, actor.gy, SNAKE_GRID)
      const st = actorStates[i]
      st.x = lerp(start.x, dest.x, t)
      st.z = lerp(start.z, dest.z, t)
      st.y = lerp(start.y, 0.02, t)
      st.yaw = lerpAngle(start.yaw, actor.yaw, t)
      st.tiltZ = lerp(start.tiltZ, 0, t)
      st.tiltX = 0
      st.scale = lerp(start.scale, i === focusedIndex ? 0.96 : actor.role === 'spectator' ? 0.86 : 0.84, t)
      const jumpPeak = start.y > 1 ? 1.35 : 0.72
      st.hop = Math.sin(transitionProgress * Math.PI) * jumpPeak
    }

    arena.setOpacity(t, false)

    if (transitionProgress >= 1) {
      mode = 'playing'
      emitState(true)
    }
  }

  function updatePlaying(dt) {
    const events = snakeEngine.update(dt)
    const snap = snakeEngine.getSnapshot()

    for (const ev of events) {
      if (ev.event === 'caught') {
        const entry = displayEntries[ev.actorIndex]
        lastCaughtLogin = entry?.login || ''
        emitState(true)
      } else if (ev.event === 'victory') {
        mode = 'victory'
        emitState(true)
      } else if (ev.event === 'gameover') {
        mode = 'gameover'
        emitState(true)
      }
    }

    const moveT = snap.moveProgress
    for (let i = 0; i < actorStates.length; i++) {
      const actor = snap.actors[i]
      const st = actorStates[i]

      if (actor.role === 'spectator') {
        st.x = actor.wx
        st.z = actor.wz
        st.y = 0.02
        st.yaw = lerpAngle(st.yaw, actor.yaw, Math.min(1, dt * 8))
        st.scale = 0.86
        st.tiltX = 0
        if (!reducedMotion) {
          const wave = Math.sin(animTime * 3.2 + actor.cheerPhase)
          st.hop = Math.max(0, wave) * 0.16
          st.tiltZ = Math.sin(animTime * 2.8 + actor.cheerPhase) * 0.06
        } else {
          st.hop = 0
          st.tiltZ = 0
        }
        continue
      }

      const from = gridToWorld(actor.prevGx, actor.prevGy, SNAKE_GRID)
      const to = gridToWorld(actor.gx, actor.gy, SNAKE_GRID)
      const interp = actor.role === 'free' ? easeOutCubic(actor.roamAge) : moveT
      const moving = actor.prevGx !== actor.gx || actor.prevGy !== actor.gy

      st.x = lerp(from.x, to.x, interp)
      st.z = lerp(from.z, to.z, interp)
      st.y = 0.02
      st.yaw = lerpAngle(st.yaw, actor.yaw, Math.min(1, dt * 16))
      st.scale = actor.role === 'head' ? 0.98 : actor.role === 'body' ? 0.88 : 0.82

      if (actor.role === 'head' || actor.role === 'body') {
        const bounce = Math.sin(moveT * Math.PI)
        st.hop = reducedMotion ? 0 : bounce * (actor.role === 'head' ? 0.3 : 0.22)
        st.tiltZ = reducedMotion ? 0 : Math.sin(animTime * 11 + i * 0.9) * 0.08
        st.tiltX = reducedMotion ? 0 : 0.07
      } else {
        st.hop = !reducedMotion && moving && actor.roamAge < 1 ? Math.sin(actor.roamAge * Math.PI) * 0.24 : 0
        st.tiltZ = !reducedMotion && moving && actor.roamAge < 1 ? Math.sin(animTime * 14 + i) * 0.1 : 0
        st.tiltX = 0
      }
    }

    arena.setOpacity(1, mode === 'victory' ? 'victory' : mode === 'gameover' ? 'danger' : 'normal')
    emitState(false)
  }

  function updateGameOver(dt) {
    animTime += dt
    arena.setOpacity(1, 'danger')
    if (focusedIndex >= 0 && actorStates[focusedIndex] && !reducedMotion) {
      actorStates[focusedIndex].tiltZ = Math.sin(animTime * 18) * 0.14
    }
  }

  function updateVictory(dt) {
    animTime += dt
    arena.setOpacity(1, 'victory')
    if (!reducedMotion) {
      for (let i = 0; i < actorStates.length; i++) {
        const st = actorStates[i]
        const wave = Math.sin(animTime * 5.2 + i * 0.45)
        st.hop = Math.max(0, wave) * 0.36
        st.tiltZ = Math.sin(animTime * 4.4 + i * 0.45) * 0.1
      }
    }
  }

  function updateReturning(dt) {
    const duration = reducedMotion ? 0.15 : 0.75
    transitionProgress = Math.min(1, transitionProgress + dt / duration)
    const t = easeInOutCubic(transitionProgress)

    for (let i = 0; i < formationSlots.length; i++) {
      const start = transitionStarts[i]
      const slot = formationSlots[i]
      const st = actorStates[i]
      const selected = i === focusedIndex
      st.x = lerp(start.x, slot.x, t)
      st.z = lerp(start.z, slot.z, t)
      st.y = lerp(start.y, slot.y, t)
      st.yaw = lerpAngle(start.yaw, selected ? 0.08 : slot.rotationY, t)
      st.tiltZ = lerp(start.tiltZ, slot.tiltZ, t)
      st.tiltX = lerp(0, slot.tiltX || 0, t)
      st.scale = lerp(start.scale, slot.scale * (selected ? 1.14 : 1), t)
      st.hop = Math.sin(transitionProgress * Math.PI) * (slot.layer > 0 ? 1.4 : 0.65)
    }

    arena.setOpacity(1 - t, false)

    if (transitionProgress >= 1) {
      mode = 'formation'
      snakeEngine = null
      lastCaughtLogin = ''
      applyFormationInstant()
      emitState(true)
    }
  }

  function shouldAnimate() {
    if (!activeBatch) return false
    if (mode !== 'formation') return true
    return !reducedMotion
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
  }

  function ensureLoop() {
    if (rafId || !shouldAnimate()) return
    lastFrameTs = performance.now()
    const tick = now => {
      rafId = 0
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTs) / 1000))
      lastFrameTs = now
      animTime += dt

      if (mode === 'formation') updateFormationIdle(dt)
      else if (mode === 'scattering') updateScattering(dt)
      else if (mode === 'playing') updatePlaying(dt)
      else if (mode === 'gameover') updateGameOver(dt)
      else if (mode === 'victory') updateVictory(dt)
      else if (mode === 'returning') updateReturning(dt)

      const targetDim = mode === 'formation' && focusedIndex >= 0 ? 1 : 0
      focusDim = reducedMotion ? targetDim : lerp(focusDim, targetDim, 1 - Math.exp(-9 * dt))

      syncCamera(false, dt)
      writeTransforms()
      render()

      if (shouldAnimate() && !document.hidden) {
        rafId = requestAnimationFrame(tick)
      }
    }
    rafId = requestAnimationFrame(tick)
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop()
    else ensureLoop()
  })

  let pointerDownPos = null
  renderer.domElement.addEventListener('pointerdown', event => {
    pointerDownPos = { x: event.clientX, y: event.clientY }
  })
  renderer.domElement.addEventListener('click', event => {
    if (mode !== 'formation' || !actorStates.length) return
    if (pointerDownPos && Math.hypot(event.clientX - pointerDownPos.x, event.clientY - pointerDownPos.y) > 8) return
    const rect = renderer.domElement.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const clickX = event.clientX - rect.left
    const clickY = event.clientY - rect.top

    let bestIndex = -1
    let bestScore = Infinity
    for (let i = 0; i < actorStates.length; i++) {
      const st = actorStates[i]
      projectVec.set(st.x, st.y + 1.85 * st.scale, st.z)
      projectVec.project(camera)
      if (projectVec.z < -1 || projectVec.z > 1) continue
      const sx = (projectVec.x * 0.5 + 0.5) * rect.width
      const sy = (-projectVec.y * 0.5 + 0.5) * rect.height
      const dist = Math.hypot(sx - clickX, sy - clickY)
      if (dist < 34) {
        const score = dist + projectVec.z * 12
        if (score < bestScore) {
          bestScore = score
          bestIndex = i
        }
      }
    }
    if (bestIndex >= 0) {
      const picked = displayEntries[bestIndex]
      if (picked) {
        focusedIndex = bestIndex
        lastColorFocus = -2
        rebuildFocusedHero()
        if (reducedMotion) focusDim = 1
        callbacks.onPick?.(picked)
        if (!rafId) {
          syncCamera(true)
          writeTransforms()
          render()
        }
        emitState(true)
      }
    }
  })

  function update(entries, focusedLogin) {
    const visible = entries.slice(0, PLAZA_CAPACITY)
    let nextFocus = focusedLogin
      ? visible.findIndex(entry => entry.login.toLowerCase() === focusedLogin.toLowerCase())
      : -1

    if (focusedLogin && nextFocus === -1) {
      const external = entries.find(entry => entry.login.toLowerCase() === focusedLogin.toLowerCase())
      if (external) {
        visible.pop()
        visible.unshift(external)
        nextFocus = 0
      }
    }

    displayEntries = visible
    formationSlots = buildFormationSlots(letter, displayEntries.length)
    focusedIndex = nextFocus

    disposeBatch()
    if (mode !== 'formation') {
      mode = 'formation'
      snakeEngine = null
      lastCaughtLogin = ''
    }

    if (!displayEntries.length) {
      stopLoop()
      actorStates.length = 0
      shadow.count = 0
      shadow.instanceMatrix.needsUpdate = true
      stagePads.count = 0
      stagePads.visible = false
      stagePillars.count = 0
      stagePillars.visible = false
      spotlight.visible = false
      spotlightBeam.visible = false
      disposeFocusedHero()
      focusDim = 0
      beacon.visible = false
      headArrow.visible = false
      arena.setOpacity(0, false)
      render()
      emitState(true)
      return
    }

    const models = displayEntries.map((entry, index) => makeFigure(entry.figure, {
      pose: formationSlots[index].pose,
      headPitch: formationSlots[index].headPitch || 0
    }))
    activeBatch = buildDynamicBatch(models)
    crowd.add(activeBatch.group)
    lastColorDim = -1
    lastColorFocus = -2
    updateStagePads()
    rebuildFocusedHero()
    if (reducedMotion) focusDim = focusedIndex >= 0 ? 1 : 0

    actorStates.length = displayEntries.length
    applyFormationInstant()
    syncCamera(!hasCameraPosition || reducedMotion)
    render()
    emitState(true)
    ensureLoop()
  }

  function startGame(initialDirection = 'right') {
    if (!displayEntries.length || focusedIndex < 0) return false
    if (mode === 'playing' || mode === 'scattering') return false
    lastCaughtLogin = ''
    snakeEngine = createPlazaSnake({
      actorCount: displayEntries.length,
      headIndex: focusedIndex,
      initialDirection,
      grid: SNAKE_GRID
    })
    captureStarts()
    transitionProgress = 0
    mode = 'scattering'
    emitState(true)
    ensureLoop()
    return true
  }

  function setDirection(dir) {
    if ((mode === 'playing' || mode === 'scattering') && snakeEngine) {
      return snakeEngine.queueDirection(dir)
    }
    return false
  }

  function resetToFormation() {
    if (mode === 'formation') return false
    captureStarts()
    transitionProgress = 0
    mode = 'returning'
    emitState(true)
    ensureLoop()
    return true
  }

  function restartGame(initialDirection = 'right') {
    if (!displayEntries.length || focusedIndex < 0) return false
    return startGame(initialDirection)
  }

  function getDisplayEntries() {
    return displayEntries
  }

  function getState() {
    return {
      letter,
      mode,
      focusedLogin: focusedIndex >= 0 ? displayEntries[focusedIndex]?.login : null
    }
  }

  return {
    letter,
    update,
    startGame,
    setDirection,
    resetToFormation,
    restartGame,
    getDisplayEntries,
    getState
  }
}
