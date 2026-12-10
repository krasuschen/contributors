import { drawDifyLogo, drawGraduationFigure } from './graduation-stage.js'
import { sceneMessages } from './graduation-scene-messages.js'
import { createDeliveryTimeline } from './graduation-deliveries.js'
import { createPRTrail } from './graduation-pr-trails.js'
import { containsPRCube, drawPRBlock } from './graduation-photo-blocks.js'
import { drawCottageConfetti, drawIssueMark, tossPullRequest } from './graduation-delivery-art.js'
import { sameIssues } from './graduation-issue-links.js'
import { createGatheringMotion } from './graduation-gathering-motion.js'
import { createPlazaReviews } from './graduation-plaza-reviews.js'

const width = 1200
const height = 700
const blue = '#0033ff'
const ink = '#192957'
const tileRatio = 144 / 168
const point = (u, v, z = 0) => [465 + 724 * u - 434 * v, 150 + 208 * u + 279 * v - z]
const masks = new WeakMap()

// Read alpha once per sheet/prop. Transparent corners must not swallow a click
// on a smaller figure standing behind the one in front.
function opaque(image, x, y) {
  const w = image.width, h = image.height
  if (x < 0 || y < 0 || x >= w || y >= h) return false
  let alpha = masks.get(image)
  if (!alpha) {
    const buffer = document.createElement('canvas')
    buffer.width = w
    buffer.height = h
    const source = buffer.getContext('2d', { willReadFrequently: true })
    source.drawImage(image, 0, 0)
    const pixels = source.getImageData(0, 0, w, h).data
    alpha = new Uint8Array(w * h)
    for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[i * 4 + 3]
    masks.set(image, alpha)
  }
  return alpha[Math.floor(y) * w + Math.floor(x)] > 46
}

function shape(ctx, points, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
  ctx.closePath()
  ctx.fill()
}

function line(ctx, from, to, color, weight = 1) {
  ctx.strokeStyle = color
  ctx.lineWidth = weight
  ctx.beginPath()
  ctx.moveTo(...from)
  ctx.lineTo(...to)
  ctx.stroke()
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
}

function block(ctx, u, v, w, d, bottom, top, colors) {
  const a = point(u, v, top), b = point(u + w, v, top)
  const c = point(u + w, v + d, top), e = point(u, v + d, top)
  const foot = point(u + w, v + d, bottom)
  shape(ctx, [e, c, foot, point(u, v + d, bottom)], colors[1])
  shape(ctx, [b, c, foot, point(u + w, v, bottom)], colors[2])
  shape(ctx, [a, b, c, e], colors[0])
}

function floor(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, '#dce8ff')
  sky.addColorStop(0.46, '#f6f6ff')
  sky.addColorStop(1, '#e1e6f6')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)
  const sun = ctx.createRadialGradient(280, 92, 6, 280, 92, 245)
  sun.addColorStop(0, '#fffbefd0')
  sun.addColorStop(1, '#fffbef00')
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, width, height)
  for (const [x, y, rx] of [[125, 111, 49], [184, 108, 35], [618, 76, 37], [665, 74, 21], [1108, 128, 47]]) {
    oval(ctx, x, y, rx, 5, '#ffffffa6')
  }
  // A single elevated, tiled terrace keeps the crowd and the cottage on the same plane.
  oval(ctx, 631, 488, 544, 126, '#8090be15')
  block(ctx, 0, 0, 1, 1, -19, 0, ['#f4f5fc', '#c7d3ee', '#aebde1'])
  block(ctx, 0, 0, 1, 1, -4, 0, ['#eef1fa', '#f9faff', '#d3def2'])
  for (let i = 1; i < 24; i++) {
    const t = i / 24
    line(ctx, point(t, 0), point(t, 1), '#dce2f2', 1)
    line(ctx, point(0, t), point(1, t), '#dce2f2', 1)
  }
  for (const [u, v, w, d] of [[0, 0.405, 1, 0.13], [0.275, 0, 0.105, 1], [0.655, 0.29, 0.115, 0.115]]) {
    shape(ctx, [point(u, v), point(u + w, v), point(u + w, v + d), point(u, v + d)], '#fbfbffcd')
  }
  // Posts and handrails follow the two rear edges of the terrace.
  for (const axis of [0, 1]) {
    const at = (n, z) => point(axis ? 0.008 : n, axis ? n : 0.008, z)
    for (let i = 0; i <= 12; i++) line(ctx, at(i / 12, 0), at(i / 12, 17), '#a5b5d6', 3)
    line(ctx, at(0, 16), at(1, 16), '#fbfcff', 4)
  }
}

const cottageArea = [0.505, 0.05, 0.865, 0.348]
const planted = [
  [0.083, 0.11], [0.157, 0.065], [0.055, 0.775], [0.91, 0.9]
]
const benches = [[0.18, 0.18], [0.73, 0.91]]
const obstacles = [
  cottageArea,
  ...planted.map(([u, v]) => [u - 0.025, v - 0.036, u + 0.025, v + 0.036]),
  ...benches.map(([u, v]) => [u - 0.032, v - 0.018, u + 0.075, v + 0.026])
]

const cottageFootprint = { u: 0.523, v: 0.068, w: 0.306, d: 0.217 }
const mailSlot = { left: 0.684, width: 0.137, bottom: 18, height: 4 }
function frontPoint(t, z) {
  const { u, v, w, d } = cottageFootprint
  return point(u + w * t, v + d, z)
}

const repairStages = 8
const cottageEave = 76, cottageRidge = cottageEave + 57
const cottageSign = point(cottageFootprint.u + cottageFootprint.w * .62,
  cottageFootprint.v + cottageFootprint.d / 2, cottageRidge)

function paintRepairGauge(ctx, progress) {
  const [x, y] = cottageSign
  ctx.save()
  ctx.lineCap = 'round'
  line(ctx, [x - 37, y - 26], [x + 37, y - 26], '#fff', 8)
  line(ctx, [x - 37, y - 26], [x + 37, y - 26], '#c6d4eb', 4)
  if (progress > 0) line(ctx, [x - 37, y - 26], [x - 37 + 74 * progress, y - 26], blue, 4)
  ctx.restore()
}

function cottage(ctx, label, stage) {
  const { u, v, w, d } = cottageFootprint
  const eave = cottageEave
  const front = v + d
  const rightPoint = (t, z) => point(u + w, v + d * t, z)
  const frontRect = (x, y, w, h, color) => shape(ctx, [
    frontPoint(x, y), frontPoint(x + w, y), frontPoint(x + w, y + h), frontPoint(x, y + h)
  ], color)
  block(ctx, u - 0.019, v - 0.017, w + 0.038, d + 0.05, 0, 7, ['#dae2f7', '#bac8e5', '#9baed6'])
  for (let i = 0; i < 3; i++) {
    block(ctx, u + w * 0.63, front + 0.008, 0.079, 0.059 - 0.019 * i, i * 2.5, (i + 1) * 2.5,
      ['#fffaf0', '#d5d7e8', '#b7bbd7'])
  }
  block(ctx, u, v, w, d, 7, eave, ['#f9fbff', '#fffaf3', '#e3e9f8'])
  frontRect(0.063, 23, 0.432, 35, '#61759f')
  frontRect(0.074, 25, 0.41, 31, '#c4e0ff')
  frontRect(0.085, 26, 0.054, 29, '#e5f1ff')
  frontRect(0.22, 25, 0.013, 31, '#879ac5')
  frontRect(0.39, 25, 0.013, 31, '#879ac5')
  frontRect(0.045, 19, 0.47, 4, '#a1add2')
  if (stage < 3) {
    // Boards sit on the window reveal, leaving the original frame visible behind them.
    const plank = (x0, z0, x1, z1) => {
      shape(ctx, [frontPoint(x0, z0), frontPoint(x1, z1), frontPoint(x1, z1 + 5), frontPoint(x0, z0 + 5)], '#b39e86')
      for (const [x, z] of [[x0 + .014, z0], [x1 - .014, z1]]) {
        const [px, py] = frontPoint(x, z + 2)
        oval(ctx, px, py, 1.2, 1.2, '#665e66')
      }
    }
    frontRect(.075, 25, .41, 31, '#677691')
    plank(.06, 23, .50, 49)
    if (stage < 2) plank(.06, 48, .50, 24)
  }
  if (stage < 4) {
    for (const [start, z] of [[.555, 68], [.93, 44]]) {
      const crack = [[start, z], [start - .023, z - 9], [start + .004, z - 13], [start - .035, z - 22]]
      for (let i = 1; i < crack.length; i++) line(ctx, frontPoint(...crack[i - 1]), frontPoint(...crack[i]), '#9597a2', 1.8)
    }
  }
  frontRect(0.65, 8, 0.216, 52, '#586b9c')
  frontRect(0.663, 9, 0.19, 49, '#adc9f2')
  frontRect(0.679, 28, 0.155, 26, '#deecff')
  frontRect(0.809, 22, 0.011, 7, ink)
  frontRect(mailSlot.left, mailSlot.bottom, mailSlot.width, mailSlot.height, '#435b8d')
  for (const at of [0.19, 0.61]) {
    shape(ctx, [rightPoint(at, 26), rightPoint(at + 0.21, 26), rightPoint(at + 0.21, 51), rightPoint(at, 51)], '#889bc4')
    shape(ctx, [rightPoint(at + 0.021, 28), rightPoint(at + 0.189, 28), rightPoint(at + 0.189, 49), rightPoint(at + 0.021, 49)], '#cadfff')
  }

  // A standing-seam cobalt roof casts a deep fascia above the pale shopfront.
  const x0 = u - 0.021, x1 = u + w + 0.021, y0 = v - 0.028, y1 = front + 0.028, mid = (y0 + y1) / 2
  const ridge = cottageRidge, low = eave + 2
  shape(ctx, [point(x1, y0, low), point(x1, mid, ridge), point(x1, y1, low)], '#7488c4')
  shape(ctx, [point(x0, y0, low), point(x1, y0, low), point(x1, mid, ridge), point(x0, mid, ridge)], '#9bb7ff')
  const enamel = ctx.createLinearGradient(0, point(x0, mid, ridge)[1], 0, point(x1, y1, low)[1])
  enamel.addColorStop(0, '#6487f4')
  enamel.addColorStop(1, '#3456cf')
  const rafter = (t, slope) => point(x0 + (x1 - x0) * t, mid + (y1 - mid) * slope, ridge + (low - ridge) * slope)
  if (stage < 6) {
    // Open bays reveal the interior and purlins until the new roof sheets reach them.
    shape(ctx, [rafter(0, .17), rafter(1, .17), rafter(1, .95), rafter(0, .95)], '#69738c')
    for (const slope of [.24, .58, .90]) line(ctx, rafter(0, slope), rafter(1, slope), '#b6a594', 4)
    const installed = [0, 2, 5, 1, 4, 6, 0, 5, 3, 0]
    for (const [i, milestone] of installed.entries()) {
      const left = i / 10, right = (i + 1) / 10
      if (stage >= milestone) {
        shape(ctx, [rafter(left, 0), rafter(right, 0), rafter(right, 1), rafter(left, 1)], milestone ? enamel : '#8195bc')
      }
      line(ctx, rafter(left, 0), rafter(left, 1), stage >= milestone ? '#a0b6dd' : '#cab6a2', 2.5)
    }
  } else {
    shape(ctx, [rafter(0, 0), rafter(1, 0), rafter(1, 1), rafter(0, 1)], enamel)
    for (let i = 1; i < 10; i++) line(ctx, rafter(i / 10, 0), rafter(i / 10, 1), '#7898f3', 2)
  }
  shape(ctx, [point(x0, y1, low), point(x1, y1, low), point(x1, y1, low - 6), point(x0, y1, low - 6)], stage < 6 ? '#827d87' : '#263f99')
  line(ctx, rafter(0, 0), rafter(1, 0), stage < 6 ? '#b5aca4' : '#cbdcff', 4)
  // A small attic window sits in the gable, following the plane of its wall.
  const attic = (radius, color) => {
    const ring = Array.from({ length: 24 }, (_, i) => {
      const angle = i * Math.PI / 12
      return point(x1, mid + Math.cos(angle) * radius / 470, low + 17 + Math.sin(angle) * radius)
    })
    shape(ctx, ring, color)
  }
  attic(10, '#dce7ff')
  attic(7, '#536da7')
  const awning = (t, far) => point(u + w * t, front + (far ? 0.037 : 0), far ? 53 : 66)
  const stripes = stage === repairStages ? 7 : stage === 7 ? 4 : 0
  for (let i = 0; i < stripes; i++) {
    const a = 0.044 + i * 0.068, b = a + 0.068
    shape(ctx, [awning(a, 0), awning(b, 0), awning(b, 1), awning(a, 1)], i % 2 ? '#f7f8ff' : '#8098e6')
    const [ax, ay] = awning(a, 1), [bx, by] = awning(b, 1)
    shape(ctx, [[ax, ay], [bx, by], [bx, by + 5], [ax, ay + 5]], i % 2 ? '#dfe4f6' : '#667dca')
  }
  if (stage > 0 && stage < repairStages) {
    // A ladder leans against the gable while the contributors fit the roof and awning.
    const rail = (t, z) => {
      const [x, y] = rightPoint(t, z)
      return [x + 13 * (1 - z / eave), y + 4 * (1 - z / eave)]
    }
    for (const t of [.28, .43]) line(ctx, rail(t, 4), rail(t, eave), '#887a70', 3.5)
    for (let z = 13; z < eave; z += 11) line(ctx, rail(.28, z), rail(.43, z), '#b59c81', 3)
  }
  // This sign belongs to the same clickable object as the roof and doorway.
  const [cx, anchorY] = cottageSign
  const y = anchorY - 60
  ctx.font = '600 21px "Helvetica Neue", system-ui, sans-serif'
  const signWidth = Math.max(154, Math.min(310, Math.ceil(ctx.measureText(label).width) + 64))
  const arrowX = cx + signWidth / 2 - 28
  line(ctx, [cx, y + 35], [cx, anchorY - 3], '#6f83af', 2)
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#c3cee7'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.roundRect(cx - signWidth / 2, y, signWidth, 38, 19)
  ctx.fill()
  ctx.stroke()
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillStyle = ink
  ctx.fillText(label, cx - 9, y + 20, signWidth - 64)
  line(ctx, [arrowX, y + 22], [arrowX + 7, y + 15], blue, 2.2)
  line(ctx, [arrowX, y + 15], [arrowX + 7, y + 15], blue, 2.2)
  line(ctx, [arrowX + 7, y + 15], [arrowX + 7, y + 22], blue, 2.2)
}

function tree(ctx, u, v, variant) {
  const [x, y] = point(u, v)
  block(ctx, u - 0.023, v - 0.03, 0.046, 0.06, 0, 9, ['#d8dff1','#bfcae2','#aab8d5'])
  line(ctx, [x, y - 7], [x, y - 45],'#9495b6', 5)
  oval(ctx, x, y - 51, 20, 33, variant ? '#9eabe0' : '#aca8de')
  oval(ctx, x - 5, y - 55, 15, 28, variant ? '#c3cef2' : '#cecaef')
}

function bench(ctx, u, v) {
  for (const x of [u, u + 0.058]) block(ctx, x, v, 0.007, 0.022, 0, 12, ['#92a2c2','#8a99ba','#6c7c9e'])
  for (let i = 0; i < 3; i++) block(ctx, u - 0.01, v + 0.01 * i, 0.088, 0.009, 10, 13, ['#b9c6e8','#98a8cf','#8294bc'])
  block(ctx, u - 0.01, v - 0.005, 0.088, 0.008, 15, 25, ['#d5def1','#b6c3e3','#8c9cc4'])
}

// Cache architecture and vegetation separately, so people can pass behind them.
function layer(x, y, w, h, depth, paint) {
  const image = document.createElement('canvas')
  image.width = w
  image.height = h
  const ctx = image.getContext('2d')
  ctx.translate(-x, -y)
  paint(ctx)
  return { image, x, y, depth, contains: (px, py) => opaque(image, px - x, py - y) }
}

export function createPlazaCottage(language, stage = repairStages) {
  return layer(673, 48, 399, 381, point(0.83, 0.29)[1], ctx => cottage(ctx, sceneMessages[language].house, stage))
}

function walkable(u, v) {
  return u >= 0.035 && u <= 0.965 && v >= 0.035 && v <= 0.965 &&
    !obstacles.some(([a, b, c, d]) => u > a && u < c && v > b && v < d)
}

function distanceSquared(x, y, other) {
  return (x - other.x) ** 2 + ((y - other.depth) * 0.72) ** 2
}

function personHeight(size, u, v) {
  return size * (0.85 + 0.23 * (u + v) / 2)
}

function chooseDestination(person, others, size) {
  for (let i = 0; i < 12; i++) {
    const du = (Math.random() - 0.5) * 0.58, dv = (Math.random() - 0.5) * 0.58
    const u = person.u + du, v = person.v + dv
    if (!walkable(u, v)) continue
    const steps = Math.ceil(Math.max(Math.abs(du), Math.abs(dv)) / 0.012)
    if (steps < 3) continue
    let clear = true
    for (let j = 1; j < steps && clear; j++) clear = walkable(person.u + du * j / steps, person.v + dv * j / steps)
    if (!clear) continue
    const [x, y] = point(u, v), [px, py] = point(person.u, person.v)
    if (others.length <= 24 && others.some(other => other !== person && distanceSquared(x, y, other) < (size * 0.51) ** 2)) continue
    const seconds = Math.hypot(x - px, (y - py) * 1.3) / person.speed
    person.vu = du / seconds
    person.vv = dv / seconds
    person.remaining = seconds
    person.flip = x < px
    return
  }
  person.wait = 0.25
}

function walkers(contributors, atlas, size, props) {
  if (!contributors.length) return []
  const span = Math.ceil(Math.sqrt(contributors.length * 1.65)) + 2
  const [startX, startY] = point(0.48, 0.58)
  const sites = [{ u: 0.48, v: 0.58, x: startX, depth: startY }]
  for (let i = 0; i < span; i++) for (let j = 0; j < span; j++) {
    const u = 0.045 + 0.91 * (i + 0.25 + 0.5 * Math.random()) / span
    const v = 0.045 + 0.91 * (j + 0.25 + 0.5 * Math.random()) / span
    if (!walkable(u, v)) continue
    const [x, y] = point(u, v)
    const head = y - personHeight(size, u, v) * 0.69
    const blocked = props.some(prop => prop.depth > y && opaque(prop.image, x - prop.x, head - prop.y))
    sites.push({ u, v, x, depth: y, room: Infinity, weight: blocked ? 0.24 : 1 })
  }
  let next = 0
  return contributors.map(({ login, githubId }, index) => {
    const [{ u, v, x, depth }] = sites.splice(next, 1)
    let best = -1
    for (const [i, site] of sites.entries()) {
      site.room = Math.min(site.room, distanceSquared(x, depth, site))
      const score = site.room * site.weight
      if (score > best) {
        next = i
        best = score
      }
    }
    return {
      u, v, login, index, sprite: atlas.spriteFor(login, index, githubId), speed: 18 + Math.random() * 23,
      phase: Math.random() * Math.PI * 2, remaining: 0, wait: Math.random() * 0.65, flip: false
    }
  })
}

function step(p, elapsed, people, size) {
  if (p.wait > 0) {
    p.wait -= elapsed
    return
  }
  if (p.remaining <= 0) chooseDestination(p, people, size)
  if (p.remaining <= 0) return
  const dt = Math.min(p.remaining, elapsed)
  p.u += p.vu * dt
  p.v += p.vv * dt
  p.remaining -= dt
  p.phase += dt * (4.2 + p.speed * 0.08)
  if (p.remaining <= 0) p.wait = 0.35 + Math.random() * 1.45
}

export function createGraduationPlaza(canvas, atlas, snapshot, {
  onMember, onHouse, onReview, onDelivery, onDeliveryState, onGathering, onQueueChange, subscribeMerges,
  reviews = createPlazaReviews(snapshot), logo, language = 'en'
}) {
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const backdrop = layer(0, 0, width, height, 0, ctx => {
    floor(ctx)
    drawDifyLogo(ctx, logo, 54, 42, 172)
  })
  let house = createPlazaCottage(language)
  const cottageLayers = new Map([[repairStages, house]])
  const props = [house]
  for (const [i, [u, v]] of planted.entries()) {
    const [x, y] = point(u, v)
    props.push(layer(Math.floor(x) - 36, Math.floor(y) - 92, 72, 100, y, ctx => tree(ctx, u, v, i % 2)))
  }
  for (const [u, v] of benches) {
    const [x, y] = point(u, v)
    props.push(layer(Math.floor(x) - 28, Math.floor(y) - 38, 93, 72, y + 15, ctx => bench(ctx, u, v)))
  }
  const size = Math.max(27, Math.min(99, Math.sqrt(200000 / Math.max(1, snapshot.contributors.length))))
  const people = walkers(snapshot.contributors, atlas, size, props)
  const gathering = createGatheringMotion(people, { walkable, project: point, size, obstacles })
  const waitingGroups = new Map()
  const timeline = createDeliveryTimeline(snapshot.contributors)
  const slot = frontPoint(mailSlot.left + mailSlot.width / 2, mailSlot.bottom + mailSlot.height / 2)
  const trails = people.map(p => createPRTrail(p.index, { project: point, walkable }))
  const cubeSprites = new Map()
  const throwing = new Map()
  let flights = []
  const deliveryTurns = new Map()
  const items = []
  let selected = -1, hovered = -1, frame = 0, previous = 0, visible = false, disposed = false
  let nameplate, lastDelivered, lastTurn, subscription, readyRecords
  let reviewLookup, notifiedIndex, notifiedRecords
  let activeScene = true
  let paused = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const paintProp = prop => ctx.drawImage(prop.image, prop.x, prop.y)

  function paintPerson(p, lift) {
    const w = p.h * tileRatio
    const flight = throwing.get(p)
    const focus = flight || gathering.has(p.index) || p.index === selected || p.index === hovered
    const shadowScale = 1 - 0.35 * lift
    oval(ctx, p.x + 1, p.depth, w * 0.28 * shadowScale, p.h * 0.05 * shadowScale, '#7686ad45')
    if (focus) {
      ctx.strokeStyle = blue
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.ellipse(p.x, p.depth, w * 0.39, p.h * 0.085, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.save()
    ctx.translate(p.x, p.feet - (flight?.hop || 0))
    if (flight) ctx.rotate(flight.lean)
    if (p.flip) ctx.scale(-1, 1)
    drawGraduationFigure(ctx, p.sprite.sheet, p.sprite.tile, -w / 2, -p.h, w, p.h)
    ctx.restore()
  }

  function paintCube(tile) {
    // Rasterize a numbered cube once per palette for the animation loop.
    const key = tile.blue ? tile.record.number : -tile.record.number
    let sprite = cubeSprites.get(key)
    if (!sprite) {
      sprite = document.createElement('canvas')
      sprite.width = 80
      sprite.height = 60
      const brush = sprite.getContext('2d')
      drawPRBlock(brush, tile.record.number, sprite.width / 2, sprite.height / 2, sprite.width, sprite.height, 0, tile.blue)
      cubeSprites.set(key, sprite)
    }
    if (tile.owner.index === (hovered < 0 ? selected : hovered)) {
      oval(ctx, tile.x, tile.depth, tile.w * .53, tile.h * .13, '#0033ff55')
    }
    ctx.drawImage(sprite, tile.x - tile.w / 2, tile.y - tile.h / 2, tile.w, tile.h)
    if (tile.record.issues?.length) drawIssueMark(ctx, tile.x + tile.w * .38, tile.y - tile.h * .29, tile.w * .18)
  }

  function addTrail(p, seconds) {
    const tiles = trails[p.index].update(p, timeline.pendingFor(p.index), seconds, timeline.regrowth)
    p.queueTiles = tiles
    if (!tiles.length) return
    const focus = p.index === (hovered < 0 ? selected : hovered)
    ctx.beginPath()
    ctx.moveTo(p.x, p.depth)
    for (const [i, tile] of tiles.entries()) {
      ctx.lineTo(tile.x, tile.depth)
      tile.owner = p
      tile.blue = i === 0
      items.push(tile)
    }
    ctx.lineWidth = focus ? 2.3 : 1.4
    ctx.strokeStyle = focus ? '#0033ff' : '#687fa9a6'
    ctx.stroke()
  }

  function notifyQueue() {
    if (selected < 0) return
    const records = readyRecords && timeline.pendingFor(selected)
    if (notifiedIndex === selected && notifiedRecords === records) return
    notifiedIndex = selected
    notifiedRecords = records
    onQueueChange?.(selected, records)
  }

  function gatherFor(delivery) {
    if (people.length < 2) return
    if (delivery.nearby) waitingGroups.set('nearby', delivery.nearby)
    // Overlapping deliveries can reach the cottage while a review request is still in flight.
    if (reviewLookup) return
    const lookup = reviews.forDelivery(delivery.record)
    reviewLookup = lookup
    lookup.then(submitted => {
      if (reviewLookup !== lookup || !running()) return
      reviewLookup = null
      const group = timeline.reviewGathering(delivery, submitted)
      if (group) waitingGroups.set('review', group)
    })
  }

  function stepGatherings(dt) {
    const wasActive = gathering.active
    gathering.advance(dt)
    if (gathering.active) return
    const shared = timeline.issueMeetings.take()
    if (shared && gathering.start(shared.indices, shared.kind, shared.issue.number)) {
      onGathering?.(shared)
      return
    }
    // Let everyone meet before the next group sets off. Keep only the most recent
    // event of each kind while the plaza is busy.
    for (const [kind, group] of waitingGroups) {
      waitingGroups.delete(kind)
      if (gathering.start(group.indices, kind)) {
        onGathering?.(group)
        return
      }
    }
    if (wasActive) onGathering?.(null)
  }

  function advanceFlights(seconds) {
    if (!seconds || !flights.length) return
    for (const { art, delivery, turn } of flights) {
      if (art.advance(seconds)) {
        timeline.receive()
        lastDelivered = delivery.record
        lastTurn = turn
        onDelivery?.(lastDelivered, turn)
        gatherFor(delivery)
      }
    }
    flights = flights.filter(({ art }) => !art.finished)
  }

  function launch(delivery, duration) {
    const person = people[delivery.index]
    const tile = person.queueTiles?.find(item => item.record.number === delivery.record.number)
    const turn = deliveryTurns.get(delivery.record.number) || 0
    deliveryTurns.set(delivery.record.number, turn + 1)
    const art = tossPullRequest(ctx, delivery.record, person, slot, tile, duration, snapshot.repository, turn)
    flights.push({ delivery, art, turn })
  }

  function paint(seconds = 0) {
    paintProp(backdrop)
    for (const p of people) {
      const [x, y] = point(p.u, p.v)
      p.x = x
      p.depth = y
      p.h = personHeight(size, p.u, p.v)
      p.feet = y + p.h * 0.018 - (p.remaining > 0 ? Math.abs(Math.sin(p.phase)) * p.h * 0.04 : 0)
    }
    timeline.advance(seconds, launch, advanceFlights)
    const stage = readyRecords ? Math.floor(timeline.repairProgress * repairStages) : 0
    if (!cottageLayers.has(stage)) cottageLayers.set(stage, createPlazaCottage(language, stage))
    house = props[0] = cottageLayers.get(stage)
    const cheer = timeline.celebration
    const lift = 4 * cheer * (1 - cheer)
    throwing.clear()
    for (const { art } of flights) if (art.thrower) throwing.set(art.thrower, art)
    gathering.paint(ctx)
    items.length = 0
    items.push(...props, ...people)
    for (const p of people) {
      if (lift) p.feet = p.depth + p.h * (0.018 - 0.5 * lift)
      addTrail(p, seconds)
    }
    items.sort((a, b) => a.depth - b.depth)
    for (const item of items) {
      if (item.owner) paintCube(item)
      else if (item.image) {
        paintProp(item)
        if (item === house && timeline.hasDeliveries) paintRepairGauge(ctx, timeline.repairProgress)
      }
      else paintPerson(item, lift)
    }
    notifyQueue()
    if (!cheer) gathering.paintBubble(ctx)
    for (const { art, delivery } of flights) art.paint(delivery.record.issues)
    if (cheer) drawCottageConfetti(ctx, slot, cheer)
    const active = people[hovered] || people[selected]
    nameplate = null
    if (!active) return
    const label = '@' + active.login
    ctx.font = '600 19px "Helvetica Neue", sans-serif'
    const w = Math.min(310, ctx.measureText(label).width + 20)
    const x = Math.max(w / 2 + 3, Math.min(width - w / 2 - 3, active.x)), y = active.feet - active.h - 14
    nameplate = { x, y, w, active }
    ctx.fillStyle = blue
    ctx.beginPath()
    ctx.roundRect(x - w / 2, y - 13, w, 26, 13)
    ctx.fill()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff'
    ctx.fillText(label, x, y + 1, w - 14)
  }

  function onScreen() { return !disposed && activeScene && !document.hidden && visible && people.length > 0 }
  function running() { return onScreen() && !paused }

  function animate(time) {
    frame = 0
    if (!running()) return
    if (time - previous >= 30) {
      const elapsed = (time - previous) / 1000
      const dt = Math.min(elapsed, 0.08)
      previous = time
      if (!timeline.celebration) {
        stepGatherings(dt)
        for (const p of people) {
          if (!gathering.has(p.index)) step(p, dt, people, size)
        }
      }
      paint(elapsed)
    }
    frame = requestAnimationFrame(animate)
  }

  function receive(state) {
    // Pending batches arrive newest-first, so wait until the full release is known.
    if (state.status !== 'ready') onDeliveryState?.(state.status)
    const records = state.status === 'ready' ? state.records : undefined
    if (readyRecords === records) return
    readyRecords = records
    const changed = timeline.setRecords(records ?? [])
    if (records) onDeliveryState?.(timeline.hasDeliveries ? 'ready' : 'empty')
    if (!changed) {
      if (records) {
        const byNumber = new Map(records.map(record => [record.number, record]))
        for (const { delivery } of flights) delivery.record = byNumber.get(delivery.record.number) ?? delivery.record
        const latest = lastDelivered && byNumber.get(lastDelivered.number)
        if (latest && !sameIssues(latest.issues, lastDelivered.issues)) {
          lastDelivered = latest
          onDelivery?.(latest, lastTurn)
        }
      }
      paint()
      return
    }
    if (running()) previous = performance.now()
    cubeSprites.clear()
    waitingGroups.clear()
    reviewLookup = null
    reviews.cancel()
    if (gathering.active) {
      gathering.clear()
      onGathering?.(null)
    }
    if (lastDelivered) {
      lastDelivered = undefined
      onDelivery?.(null)
    }
    flights = []
    deliveryTurns.clear()
    paint()
  }

  function schedule() {
    if (running()) {
      if (!frame) {
        previous = performance.now()
        frame = requestAnimationFrame(animate)
      }
    } else {
      cancelAnimationFrame(frame)
      frame = previous = 0
      reviewLookup = null
      reviews.cancel()
    }
    if (onScreen()) {
      if (subscribeMerges && !subscription) {
        // subscribe() publishes its current state synchronously.
        const current = {}
        subscription = current
        const stop = subscribeMerges(state => { if (current === subscription) receive(state) })
        if (current === subscription) current.stop = stop
        else stop()
      }
    } else {
      subscription?.stop?.()
      subscription = undefined
    }
  }

  function target(event) {
    const bounds = canvas.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width * width
    const y = (event.clientY - bounds.top) / bounds.height * height
    if (nameplate && Math.abs(x - nameplate.x) < nameplate.w / 2 && Math.abs(y - nameplate.y) < 13) {
      return nameplate.active
    }
    for (let i = items.length - 1; i >= 0; i--) {
      const p = items[i]
      if (p.owner) {
        if (containsPRCube(x - p.x, y - p.y, p.w, p.h)) return p
      } else if (p.image) {
        if (p.contains(x, y)) return p
      } else {
        const u = 0.5 + (p.flip ? -1 : 1) * (x - p.x) / (p.h * tileRatio)
        const v = 1 + (y - p.feet) / p.h
        const { sheet, tile } = p.sprite
        if (u >= 0 && u < 1 && v >= 0 && v < 1 &&
            opaque(sheet, (tile % 8 + u) * 144, (Math.floor(tile / 8) + v) * 168)) return p
      }
    }
    return null
  }

  function click(event) {
    const hit = target(event)
    if (hit === house) onHouse()
    else if (hit?.owner) {
      if (onReview) onReview(hit.record, canvas)
      else onMember(hit.owner.index)
    } else if (hit?.index !== undefined) onMember(hit.index)
  }
  function hover(event) {
    const hit = target(event)
    const next = hit?.owner?.index ?? hit?.index ?? -1
    canvas.style.cursor = hit === house || next >= 0 ? 'pointer' : 'default'
    if (next !== hovered) { hovered = next; paint() }
  }
  function leave() { if (hovered !== -1) { hovered = -1; paint() } }

  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; schedule() })
  observer.observe(canvas)
  document.addEventListener('visibilitychange', schedule)
  canvas.addEventListener('click', click)
  canvas.addEventListener('pointermove', hover)
  canvas.addEventListener('pointerleave', leave)
  paint()
  schedule()
  return {
    setAtlas(next) {
      for (const p of people) p.sprite = next.spriteFor(p.login, p.index, snapshot.contributors[p.index].githubId)
      paint()
    },
    select(index) { selected = index; paint() },
    setPaused(value, active = true) {
      paused = value
      activeScene = active
      schedule()
    },
    dispose() {
      disposed = true
      schedule()
      if (selected >= 0) onQueueChange?.(selected, undefined)
      cubeSprites.clear()
      observer.disconnect()
      document.removeEventListener('visibilitychange', schedule)
      canvas.removeEventListener('click', click)
      canvas.removeEventListener('pointermove', hover)
      canvas.removeEventListener('pointerleave', leave)
      canvas.style.removeProperty('cursor')
    }
  }
}

export { floor as drawPlazaFloor, point as plazaPoint }
