import * as T from 'three'
import { TILE } from '../graduation-atlas.js'
import { drawDifyLogo } from '../graduation-stage.js'
import {
  AQUARIUM_HEIGHT, AQUARIUM_WIDTH, BANANA_LIFETIME, BARRACKS_BOUNDS, DECK_VISIBLE_CAPACITY,
  TANK_BOTTOM, TANK_LEFT, TANK_RIGHT, WATERLINE_Y,
  boatDraftOffset, canReachDepth, clamp, clampSwimmerY, computeDeckSlots,
  growFromBanana, hashFraction, resolveAquariumMetrics
} from './metrics.js'
import { createAquariumDiorama } from './diorama.js'
import {
  CAMERA_AZIMUTH, CAMERA_FOV, CAMERA_POSITION, CAMERA_TARGET, LEFT_X, RIGHT_X,
  TANK_Z_BACK, TANK_Z_FRONT, WATER_Y, WORLD_H, WORLD_W,
  toWorldLen, toWorldX, toWorldY
} from './geometry.js'
import { SWIM_MODES, createAquariumSwimAtlas } from './swimmers.js'

const blue = '#0033ff'
const ink = '#192957'
const IDLE_RETURN_SECONDS = 15
const SPLASH_LIFE = 0.52
// The boat cannot dock closer than half its own length to either glass wall.
const DOCK_MARGIN = 94
const dockX = x => clamp(x, TANK_LEFT + DOCK_MARGIN, TANK_RIGHT - DOCK_MARGIN)
// Where the open deck sits when the boat is level; the deck layout is sized from this.
const RESTING_DECK_Y = WATERLINE_Y - 22
// Aspect ratios of the three sheet kinds a quad can sample, resolved once.
const MODE_RATIO = {
  swim: SWIM_MODES.swim.tile.w / SWIM_MODES.swim.tile.h,
  float: SWIM_MODES.float.tile.w / SWIM_MODES.float.tile.h,
  stand: TILE.width / TILE.height
}

function setQuadUV(geo, col, row, cols, rows, flip, padU = 0, padV = 0) {
  const u0 = col / cols + padU
  const u1 = (col + 1) / cols - padU
  const vTop = 1 - row / rows - padV
  const vBot = 1 - (row + 1) / rows + padV
  const left = flip ? u1 : u0
  const right = flip ? u0 : u1
  const uv = geo.attributes.uv
  uv.setXY(0, left, vTop)
  uv.setXY(1, right, vTop)
  uv.setXY(2, left, vBot)
  uv.setXY(3, right, vBot)
  uv.needsUpdate = true
}

function makeSwimmers(contributors, atlas) {
  const total = contributors.length
  return contributors.map((member, index) => {
    const metrics = resolveAquariumMetrics(member, total, index)
    const rx = hashFraction(`${member.login}:x:${index}`)
    const ry = hashFraction(`${member.login}:y:${index}`)
    const rz = hashFraction(`${member.login}:z:${index}`)
    const margin = 52
    const x = TANK_LEFT + margin + rx * (TANK_RIGHT - TANK_LEFT - margin * 2)
    const y = metrics.spawnY[0] + ry * (metrics.spawnY[1] - metrics.spawnY[0])
    const dir = hashFraction(`${member.login}:dir`) < 0.5 ? -1 : 1
    return {
      index,
      login: member.login,
      githubId: member.githubId,
      sprite: atlas.spriteFor(member.login, index, member.githubId),
      ...metrics,
      worldZ: TANK_Z_BACK + 0.65 + rz * (TANK_Z_FRONT - TANK_Z_BACK - 1.3),
      x,
      y: clampSwimmerY(metrics.tier, y),
      vx: dir * metrics.speed,
      vy: 0,
      targetX: x,
      targetY: y,
      turnTimer: 0.4 + rz * 2.4,
      phase: rz * Math.PI * 2,
      swimCycle: rz * 6,
      flip: dir < 0,
      state: 'swimming',
      hopTimer: 0,
      returnArc: null,
      screenX: x,
      screenY: y,
      mesh: null,
      lastKey: -1
    }
  })
}

export function createAquariumStage(canvas, atlas, snapshot, {
  hudCanvas, onMember, onHouse, logo, assetBase = './', claims = null
}) {
  const swimmers = makeSwimmers(snapshot.contributors, atlas)
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const hudCtx = hudCanvas?.getContext?.('2d') || null
  if (hudCanvas) { hudCanvas.width = AQUARIUM_WIDTH; hudCanvas.height = AQUARIUM_HEIGHT }

  // Initialize real Three.js 3D front-view renderer (falls back gracefully in headless tests)
  let renderer = null, scene = null, camera = null, diorama = null, swimAtlas = null
  let raycaster = null
  const sheetTextures = new WeakMap()
  const swimAbort = new AbortController()
  const swimmerGroup = new T.Group()

  function textureForSheet(sheet) {
    let tex = sheetTextures.get(sheet)
    if (!tex) {
      tex = new T.CanvasTexture(sheet)
      tex.colorSpace = T.SRGBColorSpace
      tex.minFilter = T.LinearFilter
      tex.magFilter = T.LinearFilter
      tex.generateMipmaps = false
      tex.needsUpdate = true
      sheetTextures.set(sheet, tex)
    }
    return tex
  }

  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(AQUARIUM_WIDTH, AQUARIUM_HEIGHT, false)
    renderer.setClearColor('#f4f7ff', 1)
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.06

    scene = new T.Scene()
    // The shared plaza rig is tuned for figure baking and blew the tank interior out to
    // flat white here, so this scene uses a softer version of the same light directions.
    scene.add(new T.HemisphereLight(0xfff6ec, 0x8fb9dd, 1.08))
    const key = new T.DirectionalLight(0xfff3e6, 1.15)
    key.position.set(-4, 9, 7)
    const fill = new T.DirectionalLight(0xdce7ff, 0.46)
    fill.position.set(6, 3, 8)
    const rim = new T.DirectionalLight(0xa9c6ff, 0.62)
    rim.position.set(3, 5, -6)
    scene.add(key, fill, rim)

    camera = new T.PerspectiveCamera(CAMERA_FOV, AQUARIUM_WIDTH / AQUARIUM_HEIGHT, 0.5, 220)
    camera.position.copy(CAMERA_POSITION)
    camera.lookAt(CAMERA_TARGET)

    diorama = createAquariumDiorama(scene)
    raycaster = new T.Raycaster()
    scene.add(swimmerGroup)

    // Create one lightweight textured 3D quad per contributor
    for (const p of swimmers) {
      const geo = new T.PlaneGeometry(1, 1)
      // A transparent double-sided material is drawn in two passes (back faces, then
      // front), which cost one extra draw call per swimmer. The quads are yaw-billboarded
      // at the camera and never seen from behind, so a single pass is equivalent.
      const mat = new T.MeshBasicMaterial({
        map: textureForSheet(p.sprite.sheet), transparent: true, alphaTest: 0.18,
        side: T.DoubleSide, forceSinglePass: true
      })
      const mesh = new T.Mesh(geo, mat)
      // Yaw toward the 3/4 camera once: only the roll changes per frame, and writing
      // rotation.order or .y again would re-run Quaternion.setFromEuler for nothing.
      mesh.rotation.order = 'YZX'
      mesh.rotation.y = CAMERA_AZIMUTH
      mesh.userData.swimmerIndex = p.index
      swimmerGroup.add(mesh)
      p.mesh = mesh
    }

    // Asynchronously bake real 3D multi-frame swimming & swim-ring pose atlases
    createAquariumSwimAtlas(assetBase, snapshot.contributors, claims, swimAbort.signal)
      .then(built => {
        if (disposed) { built.dispose(); return }
        swimAtlas = built
        for (const p of swimmers) p.lastKey = ''
        paint()
      })
      .catch(() => {})
  } catch {
    // No WebGL (headless tests, blocked contexts): the HUD layer still renders.
    renderer = null
  }

  const boat = {
    x: AQUARIUM_WIDTH / 2,
    y: WATERLINE_Y - 12,
    roll: 0,
    facing: 1,
    phase: 'idle',
    phaseTimer: 0,
    phaseDuration: 0,
    targetIndex: -1,
    netX: AQUARIUM_WIDTH / 2,
    netY: WATERLINE_Y,
    reelStartX: 0,
    reelStartY: 0
  }

  let boarded = []
  // Rebuilt on boarding and release rather than every frame: it allocates one slot per
  // passenger and depends only on how many are aboard.
  let deckLayout = null
  const deckLayoutFor = count => {
    if (!deckLayout || deckLayout.count !== count) {
      // Sized against the boat's resting deck line, not its bobbing one, so passengers
      // keep a constant height instead of breathing with the swell.
      deckLayout = computeDeckSlots(count, swimmers[0]?.baseHeight ?? 48, RESTING_DECK_Y, 96)
      deckLayout.count = count
    }
    return deckLayout
  }
  let banana = null
  let splash = { active: false, x: 0, age: 0, life: SPLASH_LIFE }
  let selected = -1, hovered = -1
  let idleSeconds = 0, releaseCooldown = 0, animTime = 0
  let frame = 0, previous = 0, visible = true, disposed = false
  let paused = reducedMotion.matches
  let activeNameplate = null
  const projVec = new T.Vector3()
  const gunPos = new T.Vector3()
  const netPos = new T.Vector3()
  const netEnds = [gunPos, netPos]
  const ndc = new T.Vector2()
  // Reused so a pointermove does not allocate an array the size of the crowd.
  const visibleQuads = []
  const waterMidPlane = new T.Plane(new T.Vector3(0, 0, 1), 0)
  const waterTopPlane = new T.Plane(new T.Vector3(0, 1, 0), -WATER_Y)
  const waterHitVec = new T.Vector3()

  function triggerSplash(x) {
    splash = { active: true, x, age: 0, life: SPLASH_LIFE }
  }

  function resetIdle() {
    idleSeconds = 0
    releaseCooldown = 0
  }

  function seatOnBoard(swimmer) {
    if (!swimmer) return
    swimmer.state = 'onboard'
    swimmer.returnArc = null
    swimmer.hopTimer = 0.35
    if (!boarded.includes(swimmer.index)) boarded.push(swimmer.index)
    resetIdle()
  }

  function settleActiveCapture() {
    if (boat.targetIndex < 0) return
    const current = swimmers[boat.targetIndex]
    if (current && (current.state === 'hooked' || current.state === 'showcasing')) seatOnBoard(current)
    boat.targetIndex = -1
    boat.phase = 'idle'
    boat.phaseTimer = 0
  }

  function launchCapture(index) {
    const target = swimmers[index]
    if (!target) return
    resetIdle()
    if (target.state === 'onboard') {
      // Bring a cabin-resting passenger back out onto the visible open deck with a hop.
      boarded = boarded.filter(i => i !== index)
      boarded.push(index)
      target.hopTimer = 0.55
      paint()
      return
    }
    if (boat.targetIndex === index && boat.phase !== 'idle') return
    settleActiveCapture()
    if (reducedMotion.matches || paused) {
      boat.x = dockX(target.x)
      boat.y = WATERLINE_Y - 12 + boatDraftOffset(boarded.length + 1)
      seatOnBoard(target)
      paint()
      return
    }
    target.returnArc = null
    boat.targetIndex = index
    boat.phase = 'sail'
    boat.phaseTimer = 0
    boat.phaseDuration = clamp(Math.abs(dockX(target.x) - boat.x) / 520, 0.14, 0.72)
    boat.facing = target.x >= boat.x ? 1 : -1
    schedule()
  }

  function pickWaypoint(p) {
    const margin = 48
    p.targetX = TANK_LEFT + margin + Math.random() * (TANK_RIGHT - TANK_LEFT - margin * 2)
    const preferOwn = p.tier > 0 && Math.random() < 0.65
    const yRange = preferOwn ? p.spawnY : p.roamY
    p.targetY = clampSwimmerY(p.tier, yRange[0] + Math.random() * (yRange[1] - yRange[0]))
    p.turnTimer = 1.8 + Math.random() * 2.8
  }

  function stepSimulation(dt) {
    if (banana) {
      banana.age += dt
      if (banana.age >= BANANA_LIFETIME) banana = null
    }
    for (const p of swimmers) {
      if (p.hopTimer > 0) p.hopTimer = Math.max(0, p.hopTimer - dt)
      if (p.state === 'swimming') {
        const chasing = Boolean(banana && canReachDepth(p.tier, banana.y))
        if (chasing) {
          p.targetX = banana.x
          p.targetY = clampSwimmerY(p.tier, banana.y)
          p.worldZ += (banana.z - p.worldZ) * Math.min(1, dt * 2.2)
        } else {
          p.turnTimer -= dt
          if (p.turnTimer <= 0 || Math.hypot(p.targetX - p.x, p.targetY - p.y) < 20) pickWaypoint(p)
        }
        const dx = p.targetX - p.x, dy = p.targetY - p.y
        const d = Math.hypot(dx, dy) || 1
        const moveSpeed = chasing ? p.speed * 1.25 : p.speed
        p.vx = (dx / d) * moveSpeed
        p.vy = (dy / d) * moveSpeed * (chasing ? 0.72 : (p.tier === 0 ? 0.14 : 0.42))
        p.x = clamp(p.x + p.vx * dt, TANK_LEFT + 38, TANK_RIGHT - 38)
        p.y = clampSwimmerY(p.tier, p.y + p.vy * dt)
        if (Math.abs(p.vx) > 2) p.flip = p.vx < 0
        p.phase += dt * (3.2 + moveSpeed * 0.045)
        // Faster swimmers kick and stroke faster!
        p.swimCycle += dt * (p.tier === 0 ? 3.4 : 4.6 + moveSpeed * 0.048)

        if (chasing && banana && Math.hypot(p.x - banana.x, p.y - banana.y) <= Math.max(26, p.baseHeight * 0.42)) {
          p.baseHeight = growFromBanana(p.baseHeight)
          p.hopTimer = 0.55
          banana = null
          pickWaypoint(p)
        }
      } else if (p.state === 'returning' && p.returnArc) {
        const arc = p.returnArc
        arc.age += dt
        const t = clamp(arc.age / arc.duration, 0, 1)
        p.x = arc.sx + (arc.ex - arc.sx) * t
        p.y = arc.sy + (arc.ey - arc.sy) * t - Math.sin(t * Math.PI) * arc.peak
        if (!arc.splashed && p.y >= WATERLINE_Y) { arc.splashed = true; triggerSplash(p.x) }
        if (t >= 1) {
          p.state = 'swimming'
          p.y = clampSwimmerY(p.tier, arc.ey)
          p.returnArc = null
          pickWaypoint(p)
        }
      }
    }

    const targetDraft = boatDraftOffset(boarded.length)
    boat.y += (WATERLINE_Y - 12 + targetDraft + Math.sin(animTime * 2.2) * 2.2 - boat.y) * Math.min(1, dt * 8)

    if (boat.phase === 'idle') {
      boat.roll = Math.sin(animTime * 1.6) * (0.025 + Math.min(0.03, boarded.length * 0.001))
      if (boarded.length > 0) {
        idleSeconds += dt
        if (idleSeconds >= IDLE_RETURN_SECONDS) {
          releaseCooldown -= dt
          if (releaseCooldown <= 0) {
            const idx = boarded.pop()
            const p = swimmers[idx]
            if (p) {
              const side = idx % 2 === 0 ? 1 : -1
              const lx = clamp(boat.x + side * (74 + Math.random() * 110), TANK_LEFT + 52, TANK_RIGHT - 52)
              const ly = clampSwimmerY(p.tier, p.spawnY[0] + Math.random() * (p.spawnY[1] - p.spawnY[0]))
              p.state = 'returning'
              p.returnArc = { sx: boat.x, sy: boat.y - 24, ex: lx, ey: ly, peak: 52, age: 0, duration: 0.9, splashed: false }
            }
            releaseCooldown = boarded.length > 24 ? 0.14 : 0.36
          }
        }
      }
      return
    }

    const target = swimmers[boat.targetIndex]
    if (!target) { boat.phase = 'idle'; boat.targetIndex = -1; return }
    boat.phaseTimer += dt
    const t = clamp(boat.phaseTimer / Math.max(0.01, boat.phaseDuration), 0, 1)
    if (boat.phase === 'sail') {
      const destX = dockX(target.x)
      boat.x += (destX - boat.x) * Math.min(1, dt * 10)
      boat.facing = destX >= boat.x ? 1 : -1
      boat.roll = clamp((destX - boat.x) * 0.0005, -0.07, 0.07)
      if (t >= 1 || Math.abs(destX - boat.x) < 10) {
        boat.x = destX; boat.phase = 'fire'; boat.phaseTimer = 0; boat.phaseDuration = 0.24
      }
    } else if (boat.phase === 'fire') {
      const gx = boat.x + boat.facing * 64, gy = boat.y - 10
      boat.netX = gx + (target.x - gx) * t
      boat.netY = gy + (target.y - gy) * t
      if (t >= 1) {
        target.state = 'hooked'; boat.reelStartX = target.x; boat.reelStartY = target.y
        boat.phase = 'reel'; boat.phaseTimer = 0
        boat.phaseDuration = clamp((target.y - WATERLINE_Y) / 480, 0.28, 0.68)
      }
    } else if (boat.phase === 'reel') {
      const ease = 1 - (1 - t) * (1 - t)
      const prevY = target.y
      target.x = boat.reelStartX + (boat.x - boat.reelStartX) * ease
      target.y = boat.reelStartY + (boat.y - 34 - boat.reelStartY) * ease
      boat.netX = target.x; boat.netY = target.y
      if (prevY >= WATERLINE_Y && target.y < WATERLINE_Y) triggerSplash(target.x)
      if (t >= 1) { target.state = 'showcasing'; boat.phase = 'showcase'; boat.phaseTimer = 0; boat.phaseDuration = 0.72 }
    } else if (boat.phase === 'showcase') {
      target.x = boat.x; target.y = boat.y - 46 - Math.sin(t * Math.PI) * 10
      if (t >= 1) { seatOnBoard(target); boat.targetIndex = -1; boat.phase = 'idle'; boat.phaseTimer = 0 }
    }
  }

  function applySwimmerPose(p, wx, wy, wz, heightPx, mode) {
    const mesh = p.mesh
    if (!mesh) return
    let tex, col, row, cols, rows, ratio = MODE_RATIO[mode], flip = p.flip
    const entry = swimAtlas?.entryFor(p.index, mode)
    if (entry) {
      tex = entry.texture; cols = entry.frames; rows = entry.rows
      col = Math.floor(p.swimCycle) % cols; row = entry.row
    } else {
      const { sheet, tile } = p.sprite
      tex = textureForSheet(sheet)
      cols = Math.max(1, Math.round(sheet.width / TILE.width))
      rows = Math.max(1, Math.round(sheet.height / TILE.height))
      col = tile % cols; row = Math.floor(tile / cols)
      ratio = MODE_RATIO.stand; flip = mode === 'stand' ? false : p.flip
    }

    // Bit-packed instead of a template string: this runs once per swimmer per frame, and
    // the only thing it has to answer is "are we still showing the same tile?".
    const key = tex.id * 16384 + (row << 7) + (col << 1) + (flip ? 1 : 0)
    if (p.lastKey !== key) {
      if (mesh.material.map !== tex) { mesh.material.map = tex; mesh.material.needsUpdate = true }
      const image = tex.image
      setQuadUV(mesh.geometry, col, row, cols, rows, flip,
        image?.width ? 1 / image.width : 0, image?.height ? 1 / image.height : 0)
      p.lastKey = key
    }

    const hWorld = toWorldLen(heightPx * (mode === 'swim' ? 1.4 : 1.08))
    const wWorld = hWorld * ratio
    mesh.scale.set(wWorld, hWorld, 1)
    mesh.position.set(wx, wy + (mode === 'stand' ? hWorld * 0.48 : 0), wz)
    // Roll inside the frame the yaw already established at mesh creation. One Euler.set
    // fires the quaternion rebuild once instead of once per component written.
    const roll = mode === 'swim'
      ? clamp(-p.vy / Math.max(1, p.speed) * 0.35, -0.28, 0.28) * (p.flip ? -1 : 1)
      : mode === 'stand' ? boat.roll * 0.6 : Math.sin(p.phase) * 0.05
    mesh.rotation.set(0, CAMERA_AZIMUTH, roll)

    // Cool depth colour tint for deeper swimmers, read from the depth they are actually
    // at: worldZ moves during banana chases, so deriving it here keeps the two in step.
    const depth = (p.worldZ - TANK_Z_BACK) / (TANK_Z_FRONT - TANK_Z_BACK)
    const tint = mode === 'swim' ? 1 - p.tintAlpha * (1 - depth * 0.35) : 1
    mesh.material.color.setRGB(tint, 0.94 + tint * 0.06, 1)

    // Project to 2D screen coordinates for crisp HUD nameplates
    projVec.set(mesh.position.x, mesh.position.y + hWorld * 0.52, mesh.position.z).project(camera)
    p.screenX = (projVec.x * 0.5 + 0.5) * AQUARIUM_WIDTH
    p.screenY = (-projVec.y * 0.5 + 0.5) * AQUARIUM_HEIGHT
  }

  function paintHud() {
    if (!hudCtx) return
    hudCtx.clearRect(0, 0, AQUARIUM_WIDTH, AQUARIUM_HEIGHT)
    hudCtx.lineCap = 'round'
    drawDifyLogo(hudCtx, logo, 26, 20, 114)

    // Compact +N badge above the stern cabin when overflow passengers rest inside.
    const cabinCount = deckLayoutFor(boarded.length).cabinCount
    if (cabinCount > 0 && camera) {
      projVec.set(toWorldX(boat.x) - 1.1, toWorldY(boat.y) + 0.96, 0.35).project(camera)
      const cx = (projVec.x * 0.5 + 0.5) * AQUARIUM_WIDTH
      const cy = (-projVec.y * 0.5 + 0.5) * AQUARIUM_HEIGHT
      const text = `+${cabinCount}`
      hudCtx.font = '700 12px "Helvetica Neue", sans-serif'
      const bw = Math.max(32, hudCtx.measureText(text).width + 14)
      hudCtx.fillStyle = ink
      hudCtx.beginPath()
      hudCtx.roundRect(cx - bw / 2, cy - 10, bw, 20, 10)
      hudCtx.fill()
      hudCtx.fillStyle = '#ffffff'
      hudCtx.textAlign = 'center'
      hudCtx.textBaseline = 'middle'
      hudCtx.fillText(text, cx, cy + 1)
    }

    // Active contributor nameplate with a tail, so it clearly belongs to one swimmer.
    activeNameplate = null
    const hooked = boat.targetIndex >= 0 ? swimmers[boat.targetIndex] : null
    const focus = (hooked?.state === 'showcasing' ? hooked : null) || swimmers[hovered] || swimmers[selected]
    if (focus) {
      const label = `@${focus.login}`
      hudCtx.font = '600 15px "Helvetica Neue", sans-serif'
      const w = Math.min(280, hudCtx.measureText(label).width + 24)
      const x = clamp(focus.screenX, w / 2 + 8, AQUARIUM_WIDTH - w / 2 - 8)
      const y = clamp(focus.screenY - 18, 20, AQUARIUM_HEIGHT - 24)
      hudCtx.fillStyle = focus.state === 'showcasing' ? ink : blue
      hudCtx.beginPath()
      hudCtx.roundRect(x - w / 2, y - 13, w, 26, 13)
      hudCtx.fill()
      hudCtx.beginPath()
      hudCtx.moveTo(x - 6, y + 11)
      hudCtx.lineTo(x + 6, y + 11)
      hudCtx.lineTo(clamp(focus.screenX, x - 10, x + 10), y + 21)
      hudCtx.closePath()
      hudCtx.fill()
      hudCtx.fillStyle = '#ffffff'
      hudCtx.textAlign = 'center'
      hudCtx.textBaseline = 'middle'
      hudCtx.fillText(label, x, y + 1, w - 16)
      activeNameplate = { x, y, w, person: focus }
    }
  }

  function paint() {
    // Reading a live MediaQueryList is not free, and nothing can change it mid-frame.
    const stillness = reducedMotion.matches
    if (renderer && scene && camera && diorama) {
      diorama.updateEnvironment(animTime, stillness)
      diorama.boatGroup.position.set(toWorldX(boat.x), toWorldY(boat.y) - 0.14, 0.35)
      diorama.boatGroup.rotation.z = -boat.roll
      diorama.boatTurret.rotation.y = boat.facing >= 0 ? 0 : Math.PI

      // Sync underwater & returning swimmers
      for (const p of swimmers) {
        if (p.state === 'swimming' || p.state === 'returning') {
          if (p.mesh) p.mesh.visible = true
          const bob = p.state === 'swimming' && !stillness ? Math.sin(p.phase) * (p.tier === 0 ? 3.5 : 2.2) : 0
          const mode = p.state === 'returning' ? 'stand' : (p.tier === 0 ? 'float' : 'swim')
          applySwimmerPose(p, toWorldX(p.x), toWorldY(p.y + bob), p.worldZ, p.baseHeight, mode)
        }
      }

      // Sync passengers standing in the fixed open deck zone (clear of the left cabin)
      const deckY = boat.y - 10
      const layout = deckLayoutFor(boarded.length)
      for (let i = 0; i < boarded.length; i++) {
        const p = swimmers[boarded[i]], slot = layout.slots[i]
        if (!p || !slot) continue
        if (p.mesh) p.mesh.visible = !slot.inCabin
        if (slot.inCabin) continue
        const hop = p.hopTimer > 0 ? Math.sin(p.hopTimer / 0.55 * Math.PI) * 14 : 0
        const swayX = Math.sin(boat.roll) * (-slot.dy)
        applySwimmerPose(p, toWorldX(boat.x + slot.dx + swayX), toWorldY(deckY + slot.dy - hop), 0.35 + (slot.dz || 0), slot.h, 'stand')
      }

      // Sync hooked / showcasing target + 3D net & fishing line
      const hooked = boat.targetIndex >= 0 ? swimmers[boat.targetIndex] : null
      if (hooked && (hooked.state === 'hooked' || hooked.state === 'showcasing')) {
        if (hooked.mesh) hooked.mesh.visible = true
        applySwimmerPose(hooked, toWorldX(hooked.x), toWorldY(hooked.y), 0.78, clamp(hooked.baseHeight * 1.05, 38, 60), 'stand')
      }
      const casting = boat.phase === 'fire' || boat.phase === 'reel'
      diorama.netLine.visible = casting
      diorama.netMesh.visible = casting
      if (casting) {
        diorama.boatMuzzle.getWorldPosition(gunPos)
        netPos.set(toWorldX(boat.netX), toWorldY(boat.netY), 0.8)
        diorama.netLine.geometry.setFromPoints(netEnds)
        diorama.netMesh.position.copy(netPos)
        diorama.netMesh.rotation.y += 0.12
      }

      // 3D waterline splash ring
      diorama.splashRing.visible = splash.active
      if (splash.active) {
        const prog = splash.age / splash.life
        diorama.splashRing.position.set(toWorldX(splash.x), toWorldY(WATERLINE_Y) + 0.04, 0.55)
        diorama.splashRing.scale.setScalar(0.5 + prog * 2.2)
        diorama.splashRing.material.opacity = (1 - prog) * 0.85
      }

      // Single 3D banana bait bobbing & slowly spinning in the tank
      diorama.bananaMesh.visible = Boolean(banana)
      if (banana) {
        const remaining = Math.max(0, BANANA_LIFETIME - banana.age)
        const fadeScale = remaining < 1.5 ? Math.max(0.15, remaining / 1.5) : 1
        const bob = stillness ? 0 : Math.sin(animTime * 3.4) * 0.12
        diorama.bananaMesh.position.set(toWorldX(banana.x), toWorldY(banana.y) + bob, banana.z)
        diorama.bananaMesh.rotation.set(0.18, stillness ? 0.4 : animTime * 1.4, Math.sin(animTime * 2.2) * 0.14)
        diorama.bananaMesh.scale.setScalar(1.25 * fadeScale)
      }

      renderer.render(scene, camera)
    }
    paintHud()
  }

  function running() { return !disposed && !paused && !document.hidden && visible && swimmers.length > 0 }
  function animate(time) {
    frame = 0
    if (!running()) return
    if (!previous || time - previous >= 16) {
      const dt = previous ? Math.min((time - previous) / 1000, 0.08) : 0
      previous = time
      animTime += dt
      stepSimulation(dt)
      if (splash.active) { splash.age += dt; if (splash.age >= splash.life) splash.active = false }
      paint()
    }
    frame = requestAnimationFrame(animate)
  }
  function schedule() {
    if (running()) { if (!frame) frame = requestAnimationFrame(animate) }
    else { cancelAnimationFrame(frame); frame = previous = 0 }
  }

  function hitTest(event) {
    const bounds = canvas.getBoundingClientRect()
    const px = (event.clientX - bounds.left) / bounds.width * AQUARIUM_WIDTH
    const py = (event.clientY - bounds.top) / bounds.height * AQUARIUM_HEIGHT
    if (activeNameplate && Math.abs(px - activeNameplate.x) <= activeNameplate.w / 2 && Math.abs(py - activeNameplate.y) <= 14) {
      return { kind: 'person', index: activeNameplate.person.index }
    }
    if (raycaster && camera && diorama) {
      ndc.set((px / AQUARIUM_WIDTH) * 2 - 1, -(py / AQUARIUM_HEIGHT) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      visibleQuads.length = 0
      for (const quad of swimmerGroup.children) if (quad.visible) visibleQuads.push(quad)
      const peopleHits = raycaster.intersectObjects(visibleQuads, false)
      if (peopleHits.length) return { kind: 'person', index: peopleHits[0].object.userData.swimmerIndex }
      const barracksHits = raycaster.intersectObjects(diorama.barracksGroup.children, false)
      if (barracksHits.length) return { kind: 'barracks' }
      // Check underwater mid-plane first, then top water surface (for L0 swim-ring drops).
      if (raycaster.ray.intersectPlane(waterMidPlane, waterHitVec)) {
        const wx = waterHitVec.x, wy = waterHitVec.y
        const waterPx = (wx / WORLD_W + 0.5) * AQUARIUM_WIDTH
        const waterPy = (0.5 - wy / WORLD_H) * AQUARIUM_HEIGHT
        if (waterPx >= TANK_LEFT + 20 && waterPx <= TANK_RIGHT - 20 &&
            waterPy >= WATERLINE_Y - 8 && waterPy <= TANK_BOTTOM - 16) {
          return {
            kind: 'water',
            x: clamp(waterPx, TANK_LEFT + 38, TANK_RIGHT - 38),
            y: clamp(waterPy, WATERLINE_Y + 4, TANK_BOTTOM - 28),
            z: 0
          }
        }
      }
      if (raycaster.ray.intersectPlane(waterTopPlane, waterHitVec)) {
        const wx = waterHitVec.x, wz = waterHitVec.z
        if (wx >= LEFT_X + 0.4 && wx <= RIGHT_X - 0.4 && wz >= TANK_Z_BACK + 0.4 && wz <= TANK_Z_FRONT - 0.4) {
          return {
            kind: 'water',
            x: clamp((wx / WORLD_W + 0.5) * AQUARIUM_WIDTH, TANK_LEFT + 38, TANK_RIGHT - 38),
            y: WATERLINE_Y + 8,
            z: clamp(wz, TANK_Z_BACK + 0.8, TANK_Z_FRONT - 0.8)
          }
        }
      }
      return null
    }
    if (px >= BARRACKS_BOUNDS.x && px <= BARRACKS_BOUNDS.x + BARRACKS_BOUNDS.w &&
        py >= BARRACKS_BOUNDS.y && py <= BARRACKS_BOUNDS.y + BARRACKS_BOUNDS.h) return { kind: 'barracks' }
    if (px >= TANK_LEFT + 20 && px <= TANK_RIGHT - 20 && py >= WATERLINE_Y && py <= TANK_BOTTOM - 16) {
      return { kind: 'water', x: px, y: py, z: 0 }
    }
    return null
  }

  function onClick(event) {
    const hit = hitTest(event)
    if (hit?.kind === 'barracks') onHouse?.()
    else if (hit?.kind === 'person') onMember?.(hit.index)
    else if (hit?.kind === 'water') {
      banana = { x: hit.x, y: hit.y, z: hit.z ?? 0, age: 0 }
      if (hit.y <= WATERLINE_Y + 34) triggerSplash(hit.x)
      paint()
      schedule()
    }
  }
  function onMove(event) {
    const hit = hitTest(event)
    canvas.style.cursor = hit && hit.kind !== 'water' ? 'pointer' : 'default'
    const nextHover = hit?.kind === 'person' ? hit.index : -1
    if (nextHover !== hovered) { hovered = nextHover; paint() }
  }
  function onLeave() {
    if (hovered !== -1) { hovered = -1; paint() }
  }

  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule() })
    : null
  observer?.observe(canvas)
  document.addEventListener('visibilitychange', schedule)
  canvas.addEventListener('click', onClick)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerleave', onLeave)
  paint()
  schedule()

  return {
    setAtlas(next) {
      for (const p of swimmers) { p.sprite = next.spriteFor(p.login, p.index, p.githubId); p.lastKey = '' }
      paint()
    },
    select(index, interactive = false) {
      selected = index
      if (interactive) launchCapture(index)
      else paint()
    },
    setPaused(value) { paused = value; schedule() },
    dispose() {
      disposed = true
      swimAbort.abort()
      schedule()
      observer?.disconnect()
      document.removeEventListener('visibilitychange', schedule)
      canvas.removeEventListener('click', onClick)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.style.removeProperty('cursor')
      swimAtlas?.dispose()
      renderer?.dispose()
    }
  }
}
