import { arrangePhotoSeats, drawPhotoBackdrop, drawPhotoFigure, drawPhotoRiser } from './graduation-stage.js'
import { githubId } from './github.js'

export function relayDefaultTag(releases, snapshot) {
  const index = releases.findIndex(entry => entry.tag === snapshot.tag)
  return releases.find(entry => entry.tag === snapshot.base && entry.tag !== snapshot.tag)?.tag
    ?? releases[index + 1]?.tag
    ?? releases[index - 1]?.tag
    ?? releases.find(entry => entry.tag !== snapshot.tag)?.tag
}

const account = member => githubId(member.githubId)

// Match known account IDs first so an old handle cannot steal a renamed member's place.
export function pairRelayMembers(before, after) {
  const matches = new Map()
  const used = new Set()
  const byId = new Map(), byLogin = new Map(), fromLogins = new Set(), ambiguous = new Set()
  for (const member of before) {
    const login = member.login.toLowerCase()
    if (fromLogins.has(login)) ambiguous.add(login)
    fromLogins.add(login)
  }
  after.forEach((member, index) => {
    const id = account(member), login = member.login.toLowerCase()
    if (id) byId.set(id, index)
    byLogin.set(login, byLogin.has(login) ? null : index)
  })
  before.forEach((member, index) => {
    const next = byId.get(account(member))
    if (next != null && !used.has(next)) {
      matches.set(index, next)
      used.add(next)
    }
  })
  before.forEach((member, index) => {
    if (matches.has(index)) return
    const login = member.login.toLowerCase()
    if (ambiguous.has(login)) return
    const next = byLogin.get(login)
    if (next != null && !used.has(next) && !(account(member) && account(after[next]))) {
      matches.set(index, next)
      used.add(next)
    }
  })
  return [
    ...before.map((_, from) => ({ from, to: matches.get(from) })),
    ...after.flatMap((_, to) => used.has(to) ? [] : [{ to }])
  ]
}

function endpoints(pair) {
  return [
    pair.from ?? { ...pair.to, x: 1920 },
    pair.to ?? { ...pair.from, x: -120 }
  ]
}

export function relayPose(pair, fraction, reducedMotion = false) {
  const [start, end] = endpoints(pair)
  const t = fraction * fraction * (3 - 2 * fraction)
  const x = start.x + (end.x - start.x) * t
  const ground = start.y + (end.y - start.y) * t
  const h = start.h + (end.h - start.h) * t
  const distance = Math.hypot(end.x - start.x, end.y - start.y)
  const footstep = reducedMotion ? 0 : Math.sin(Math.PI * fraction) * Math.abs(Math.sin(distance * t / 30)) * h * 0.045
  const opacity = !pair.from ? t : !pair.to ? 1 - t : 1
  return { x, y: ground - footstep, h, ground, sprite: (pair.to ?? pair.from).sprite, opacity }
}

export function createRelayStage(canvas, fromSnapshot, fromAtlas, toSnapshot, toAtlas, logo, language, title, matches) {
  const before = arrangePhotoSeats(fromSnapshot.contributors, fromAtlas)
  const after = arrangePhotoSeats(toSnapshot.contributors, toAtlas)
  const fromSeats = before.flatMap(row => row.seats), toSeats = after.flatMap(row => row.seats)
  const pairs = matches.map(({ from, to }) => ({ from: fromSeats[from], to: toSeats[to] }))
  const width = 1200, height = Math.round(width * 1040 / 1800)
  canvas.width = width
  canvas.height = height
  function background(rows) {
    const layer = document.createElement('canvas')
    layer.width = width
    layer.height = height
    const ctx = layer.getContext('2d')
    ctx.scale(width / 1800, height / 1040)
    drawPhotoBackdrop(ctx, logo, title, language)
    for (const row of [...rows].reverse()) drawPhotoRiser(ctx, row)
    return layer
  }
  const fromLayer = background(before), toLayer = background(after)
  const ctx = canvas.getContext('2d')
  let visible = []

  function paint(fraction, selected, reducedMotion) {
    ctx.drawImage(fromLayer, 0, 0)
    if (fraction > 0) {
      ctx.globalAlpha = fraction
      ctx.drawImage(toLayer, 0, 0)
      ctx.globalAlpha = 1
    }
    ctx.save()
    ctx.scale(width / 1800, height / 1040)
    if (pairs[selected]) {
      const [start, end] = endpoints(pairs[selected])
      ctx.strokeStyle = '#2052c588'
      ctx.lineWidth = 4
      ctx.setLineDash([8, 10])
      ctx.beginPath()
      ctx.moveTo(start.x, start.y)
      ctx.lineTo(end.x, end.y)
      ctx.stroke()
      ctx.setLineDash([])
    }
    visible = pairs.map((pair, index) => ({ ...relayPose(pair, fraction, reducedMotion), index }))
      .filter(seat => seat.opacity > 0 && seat.x > -seat.h && seat.x < 1800 + seat.h)
      .sort((a, b) => a.ground - b.ground)
    for (const seat of visible) {
      ctx.globalAlpha = seat.opacity
      drawPhotoFigure(ctx, seat, selected === seat.index)
    }
    ctx.restore()
  }

  function hit(x, y) {
    for (let i = visible.length - 1; i >= 0; i--) {
      const seat = visible[i]
      if (seat.opacity > 0.1 && Math.abs(x * 1800 - seat.x) <= seat.h * 0.29 &&
        y * 1040 >= seat.y - seat.h && y * 1040 <= seat.y + seat.h * 0.01) return seat.index
    }
    return -1
  }
  return { pairs, paint, hit }
}
