// Fired clay, lit from the upper left. Each palette describes the planes of one brick.
const clay = [
  { top: '#f5c49d', face: '#df9a74', base: '#cc8565', side: '#ab6a54' },
  { top: '#ecb293', face: '#cf896c', base: '#bd775d', side: '#9d604e' },
  { top: '#f5d0af', face: '#e7ad89', base: '#d69a79', side: '#b47c62' },
  { top: '#e9aa87', face: '#d58b67', base: '#c77b59', side: '#a15f48' },
  { top: '#f1bc9c', face: '#de9b7d', base: '#ca876c', side: '#a86b56' }
]
const blueGlaze = { top: '#a5baff', face: '#4768be', base: '#3958a7', side: '#2c437d' }

function plane(ctx, paint, points) {
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.closePath()
  ctx.fillStyle = paint
  ctx.fill()
}

function claySeed(login) {
  let seed = 0
  for (const letter of login) seed = (Math.imul(seed, 31) + letter.charCodeAt(0)) >>> 0
  return seed
}

export function drawContributorBrick(ctx, { member, x, y, w, h }, records = [], selected = false) {
  const seed = claySeed(member.login)
  const material = selected ? blueGlaze : clay[seed % clay.length]
  const rise = h * .16, depth = rise * .95
  const faceWidth = w - depth, chip = h * .035
  ctx.save()
  ctx.translate(x, y)
  plane(ctx, material.side, [faceWidth, rise, w, 0, w, h - rise, faceWidth, h])
  plane(ctx, material.top, [0, rise, depth, 0, w, 0, faceWidth, rise])

  // Recessed cores and a bevel make the narrow upper plane read as fired brick.
  for (const center of [.25, .5, .75]) {
    const left = faceWidth * (center - .066), right = faceWidth * (center + .066)
    plane(ctx, material.side, [
      left + depth * .7, rise * .3, right + depth * .7, rise * .3,
      right + depth * .3, rise * .7, left + depth * .3, rise * .7
    ])
  }
  const shading = ctx.createLinearGradient(0, rise, 0, h)
  shading.addColorStop(0, material.face)
  shading.addColorStop(1, material.base)
  plane(ctx, shading, [chip, rise, faceWidth - chip, rise, faceWidth, rise + chip,
    faceWidth, h - chip * 1.5, faceWidth - chip * 1.5, h, chip, h, 0, h - chip, 0, rise + chip])
  ctx.fillStyle = material.top
  ctx.fillRect(chip, rise, faceWidth - 2 * chip, h * .013)
  // Small inclusions near the edges keep the stamped lettering clear.
  let grain = seed
  for (let i = 0; i < 12; i++) {
    grain = (Math.imul(grain, 1664525) + 1013904223) >>> 0
    const gx = chip + (grain % 1000) / 1000 * (faceWidth - 2 * chip)
    const gy = (i % 2 ? .24 : .90) * h + (grain >>> 24) / 255 * h * .06
    ctx.fillStyle = i % 3 ? '#43291626' : '#fff3d850'
    ctx.fillRect(gx, gy, h * .028, h * .014)
  }

  const cx = faceWidth / 2, available = faceWidth * .91
  const [latest, previous] = records
  ctx.fillStyle = selected ? '#fff' : '#38241e'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `600 ${Math.min(h * .32, w * .14)}px system-ui, sans-serif`
  ctx.fillText('@' + member.login, cx, h * (latest ? .46 : .58), available)
  if (latest) {
    ctx.font = `600 ${h * .26}px ui-monospace, monospace`
    if (previous) {
      ctx.fillText('#' + latest.number, cx - available * .25, h * .76, available * .47)
      ctx.fillText('#' + previous.number, cx + available * .25, h * .76, available * .47)
    } else {
      ctx.fillText('#' + latest.number, cx, h * .76, available)
    }
  }
  ctx.restore()
}

// A single stone footing supports the entire wall, including short end courses.
export function drawWallFooting(ctx, bricks) {
  if (!bricks.length) return
  let left = Infinity, right = -Infinity, bottom = -Infinity
  for (const { x, y, w, h } of bricks) {
    left = Math.min(left, x)
    right = Math.max(right, x + w)
    bottom = Math.max(bottom, y + h)
  }
  const edge = Math.min(22, (right - left) * .07)
  left -= edge
  right += edge
  const lip = bottom + 5
  ctx.save()
  ctx.fillStyle = '#68749335'
  ctx.beginPath()
  ctx.ellipse((left + right) / 2, lip + 11, (right - left) * .52, 10, 0, 0, Math.PI * 2)
  ctx.fill()
  plane(ctx, '#e9eaf2', [left, lip, left + edge, bottom - 4, right, bottom - 4, right - edge, lip])
  plane(ctx, '#a5acc4', [left, lip, right - edge, lip, right - edge, lip + 9, left, lip + 9])
  plane(ctx, '#8b94b2', [right - edge, lip, right, bottom - 4, right, bottom + 5, right - edge, lip + 9])
  ctx.restore()
}
