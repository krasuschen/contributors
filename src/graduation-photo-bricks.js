export const frontBrickY = 121

// Two shades of fired clay keep the numbers distinct where the bricks overlap.
const front = { w: 50, h: 16, top: '#dbac94', face: '#ab725e', side: '#875748', ink: '#fff9f3' }
const back = { w: 45, h: 15, top: '#ead3bb', face: '#d3ac90', side: '#ac8873', ink: '#44342e' }

function face(ctx, color, points) {
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

function drawBrick(ctx, number, clay, x, y, angle, depth) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  const { w, h } = clay, left = -w / 2, right = w / 2, top = -h / 2, bottom = h / 2
  const end = depth < 0 ? left : right, rise = 5.5
  // Slightly chamfered edges catch the light from above.
  face(ctx, clay.side, [end, top, end + depth, top - rise, end + depth, bottom - rise - 1, end, bottom])
  face(ctx, clay.top, [left, top, left + depth, top - rise, right + depth, top - rise, right, top])
  const shading = ctx.createLinearGradient(0, top, 0, bottom)
  shading.addColorStop(0, clay.face)
  shading.addColorStop(1, clay.side)
  face(ctx, shading, [left, top, right, top, right, bottom - 1, right - 1.5, bottom, left + 1.5, bottom, left, bottom - 1])

  // A shallow pressed groove gives the top its brick texture.
  ctx.save()
  ctx.translate(depth / 2, top - rise / 2)
  ctx.transform(1, 0, -depth / rise, 1, 0, 0)
  ctx.beginPath()
  ctx.roundRect(-w * 0.23, -1.15, w * 0.46, 2.3, 1)
  ctx.fillStyle = clay.side
  ctx.globalAlpha *= 0.46
  ctx.fill()
  ctx.restore()

  ctx.fillStyle = clay.ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 12px ui-monospace, monospace'
  // Leave the lower corners free for the figure's hands.
  ctx.fillText('#' + number, 0, -1.8, w - 16)
  ctx.restore()
}

export function drawPRBricks(ctx, records, seed) {
  const [latest, previous] = records
  if (!latest) return
  const side = seed % 5 < 2 ? -1 : 1
  if (previous) {
    drawBrick(ctx, previous.number, back, 72 + side * (5 + seed % 4), 104, side * (0.08 + seed % 3 * 0.025), side * 6)
  }
  drawBrick(ctx, latest.number, front, 72, frontBrickY, -side * 0.035, side * 7)
}
