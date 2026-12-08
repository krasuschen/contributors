// The numbered brick rests in the contributor's arms. The remaining slots
// grow outwards and then upwards, with some bricks turned end-on.
export const frontBrickY = 121
const slots = [
  { x: 0, y: frontBrickY, width: 56, height: 17, end: 10, rise: 9, tilt: 0.03 },
  { x: -19, y: 111, width: 34, height: 15, end: -9, rise: 8, tilt: -0.30 },
  { x: 20, y: 109, width: 28, height: 15, end: 12, rise: 7, tilt: 0.41 },
  { x: -2, y: 104, width: 41, height: 14, end: 7, rise: 8, tilt: -0.12 },
  { x: -22, y: 103, width: 29, height: 13, end: 7, rise: 7, tilt: -0.91 },
  { x: 11, y: 96, width: 34, height: 13, end: 8, rise: 7, tilt: 0.21 }
]
// An upper brick tips over the lower ones at the back; the two outer bricks lean against it.
const backToFront = [2, 3, 5, 1, 4, 0]

const clay = [
  { top: '#eead80', face: '#a75539', end: '#803e2e' },
  { top: '#e99b74', face: '#b76145', end: '#884732' },
  { top: '#e8b18b', face: '#bc7957', end: '#8e573e' },
  { top: '#d68d6d', face: '#9f533f', end: '#793f33' }
]

function face(ctx, color, points) {
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.strokeStyle = '#753c2b'
  ctx.stroke()
}

function drawBrick(ctx, slot, end, color, number) {
  const { width, height, rise } = slot
  const left = -width / 2, right = width / 2, top = -height / 2, bottom = height / 2
  const nearEnd = end < 0 ? left : right
  ctx.lineJoin = 'round'
  ctx.lineWidth = 0.75
  face(ctx, color.end, [nearEnd, top, nearEnd + end, top - rise, nearEnd + end, bottom - rise, nearEnd, bottom])
  face(ctx, color.top, [left, top, left + end, top - rise, right + end, top - rise, right, top])
  const shade = ctx.createLinearGradient(0, top, 0, bottom)
  shade.addColorStop(0, color.face)
  shade.addColorStop(1, color.end)
  face(ctx, shade, [left, top, right, top, right, bottom - 1.5, right - 2, bottom, left + 1, bottom, left, bottom - 1])
  ctx.fillStyle = '#f1c69a88'
  ctx.fillRect(left + 1, top + 0.2, width * 0.61, 1)
  ctx.fillRect(right - 4, bottom - 2, 2, 0.9)
  ctx.fillStyle = '#67362099'
  ctx.fillRect(left + 2, bottom - 4, 1.5, 1.3)
  ctx.fillRect(right - 6, top + 2, 2, 1)

  // Fired-clay cores: light catches the inner lip on the near edge of each hole.
  const cores = width < 32 ? 2 : 3
  const ry = rise * 0.31, rx = Math.min(width / (cores * 3.4), 5.5)
  for (let hole = 0; hole < cores; hole++) {
    const x = left + width * (hole + 0.5) / cores + end / 2, y = top - rise / 2
    ctx.beginPath()
    ctx.ellipse(x, y + 0.6, rx + 0.45, ry + 0.45, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#f6c299'
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#6f3c2e'
    ctx.fill()
  }
  if (number) {
    // The inscription is fired straight into the long face. The short end carries a maker's mark.
    ctx.fillStyle = '#fff1db'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 12px ui-monospace, monospace'
    ctx.fillText('#' + number, 0, -2, width - 23)
    ctx.save()
    ctx.translate(nearEnd + end / 2, -rise / 2)
    ctx.transform(1, -rise / end, 0, 1, 0, 0)
    ctx.font = 'bold 7px system-ui, sans-serif'
    ctx.fillText('PR', 0, 0, Math.abs(end) - 1)
    ctx.restore()
  }
}

export function drawPRBricks(ctx, records, seed) {
  const hand = seed % 5 < 2 ? -1 : 1
  // Paint back to front so the first merge remains readable. Variations stay
  // stable across selecting a person, redrawing the scene and exporting a PNG.
  for (const i of backToFront) {
    if (i >= records.length) continue
    const slot = slots[i], number = records[i].number
    const offset = (number + seed) % 7 - 3
    ctx.save()
    ctx.translate(72 + hand * slot.x + (i ? offset * 0.65 : 0), slot.y + (i ? (number % 3) - 1 : 0))
    ctx.rotate(hand * slot.tilt + offset * (i ? 0.09 : 0.03))
    drawBrick(ctx, slot, hand * slot.end, clay[i ? (seed + number) % clay.length : 0], i === 0 ? number : null)
    ctx.restore()
  }
}
