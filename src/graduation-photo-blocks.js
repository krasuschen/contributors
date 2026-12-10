// Coordinates use the same 144 × 168 tile as the figure and its folded arms.
export const frontBlockY = 120
export const heldPRLimit = 5

const cobalt = { front: '#0033ff', top: '#91b4ff', side: '#192f9a', edge: '#c0d5ff', stamp: '#3059ae', ink: '#fff' }
const porcelain = { front: '#fff', top: '#d3e2ff', side: '#8197d6', edge: '#f3f8ff', stamp: '#728bb9', ink: '#163692' }

// The same projection defines the six-sided outline for painting and hit testing.
const sideRatio = .22
const topRatio = .23

export function containsPRCube(dx, dy, w, h) {
  const u = dx / w + .5, v = dy / h + .5
  if (u < 0 || u > 1 || v < 0 || v > 1) return false
  return u / sideRatio + v / topRatio >= 1 &&
    (1 - u) / sideRatio + (1 - v) / topRatio >= 1
}

function face(ctx, color, points) {
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

// Stamp the pull-request glyph onto the receding top plane.
function stamp(ctx, material, x, y, width, depth, rise) {
  ctx.save()
  ctx.transform(width * .39, 0, -depth * .65, rise * .65, x, y)
  ctx.strokeStyle = ctx.fillStyle = material.stamp
  ctx.lineWidth = .13
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-.33, -.32)
  ctx.lineTo(-.33, .34)
  ctx.moveTo(.33, .34)
  ctx.lineTo(.33, .02)
  ctx.quadraticCurveTo(.33, -.31, .12, -.31)
  ctx.lineTo(.01, -.31)
  ctx.moveTo(.13, -.48)
  ctx.lineTo(-.02, -.31)
  ctx.lineTo(.14, -.13)
  ctx.stroke()
  for (const [px, py] of [[-.33, -.36], [-.33, .37], [.33, .37]]) {
    ctx.beginPath()
    ctx.arc(px, py, .12, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

export function drawPRBlock(ctx, number, x, y, width, height, tilt, blue) {
  const material = blue ? cobalt : porcelain
  const left = -width / 2, right = width / 2, top = -height / 2, bottom = height / 2
  const depth = width * sideRatio, rise = height * topRatio
  const seamX = right - depth, seamY = top + rise
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  // Soften the six outer corners like the rounded studio figures, while
  // keeping the three planes crisp where they meet.
  const bevel = height * .06
  ctx.beginPath()
  ctx.moveTo(left, (seamY + bottom) / 2)
  ctx.arcTo(left, seamY, left + depth, top, bevel)
  ctx.arcTo(left + depth, top, right, top, bevel)
  ctx.arcTo(right, top, right, bottom - rise, bevel)
  ctx.arcTo(right, bottom - rise, seamX, bottom, bevel)
  ctx.arcTo(seamX, bottom, left, bottom, bevel)
  ctx.arcTo(left, bottom, left, seamY, bevel)
  ctx.closePath()
  ctx.clip()

  face(ctx, material.top, [left, seamY, left + depth, top, right, top, seamX, seamY])
  face(ctx, material.side, [seamX, seamY, right, top, right, bottom - rise, seamX, bottom])
  face(ctx, material.front, [left, seamY, seamX, seamY, seamX, bottom, left, bottom])

  ctx.beginPath()
  ctx.moveTo(left + height * .035, seamY)
  ctx.lineTo(seamX, seamY)
  ctx.lineTo(seamX, bottom - height * .035)
  ctx.lineWidth = height * .025
  ctx.strokeStyle = material.edge
  ctx.stroke()

  // The lower bevel falls into shade, while the upper front edge catches light.
  ctx.fillStyle = blue ? '#0028cb' : '#dce5fb'
  ctx.fillRect(left, bottom - bevel * .7, width - depth, bevel * .7)
  const faceWidth = width - depth
  if (width >= 24) stamp(ctx, material, 0, top + rise / 2, faceWidth, depth, rise)
  ctx.fillStyle = material.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `bold ${faceWidth * .29}px system-ui, sans-serif`
  ctx.fillText('#' + number, -depth / 2, rise * .18, faceWidth * .88)
  ctx.restore()
}

export function drawHeldPRBlocks(ctx, records, seed) {
  const [latest, previous, third, fourth, fifth] = records
  if (!latest) return
  const side = seed % 2 ? -1 : 1

  // The two most recent numbers face out, each resting on a palm.
  // Older cubes peek over them without rising into the figure's face.
  if (fifth) drawPRBlock(ctx, fifth.number, 72 - side * 8, 96, 24, 19, side * .10, true)
  if (fourth) drawPRBlock(ctx, fourth.number, 72 + side * 14, 96, 26, 20, -side * .07, false)
  if (third) drawPRBlock(ctx, third.number, 72 - side * 25, 104, 30, 23, -side * .12, true)
  if (previous) drawPRBlock(ctx, previous.number, 72 + side * 28, 116, 35, 27, side * .075, false)
  const center = previous ? 72 - side * 12 : 72
  drawPRBlock(ctx, latest.number, center, frontBlockY, 45, 35, -side * .035, true)
}
