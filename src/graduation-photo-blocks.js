// In the figure atlas, the folded hands meet just below this point on the torso.
export const frontBlockY = 120
export const heldPRLimit = 5

// Colors match the Dify brand and panel in tokens.css.
const brand = '#0033ff'
const white = '#fff'

export function drawPRBlock(ctx, number, x, y, width, height, tilt, blue) {
  const scale = Math.min(1, width / 53, height / 18)
  const inset = scale / 2
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.fillStyle = blue ? brand : white
  ctx.fillRect(-width / 2, -height / 2, width, height)
  ctx.strokeStyle = blue ? '#0028cb' : brand
  ctx.lineWidth = scale
  ctx.strokeRect(-width / 2 + inset, -height / 2 + inset, width - scale, height - scale)
  ctx.fillStyle = blue ? white : brand
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `bold ${13 * scale}px ui-monospace, monospace`
  ctx.fillText('#' + number, 0, (blue ? -2 : -.5) * scale, width - 13 * scale)
  ctx.restore()
}

export function drawHeldPRBlocks(ctx, records, seed) {
  const [latest, previous, third, fourth, fifth] = records
  if (!latest) return
  const side = seed % 2 ? -1 : 1

  // Open the bundle to either side as it fills. The top row stays below the chin.
  if (fifth) drawPRBlock(ctx, fifth.number, 72 + side * 18, 96, 36, 14, side * .15, true)
  if (fourth) drawPRBlock(ctx, fourth.number, 72 - side * (fifth ? 18 : 4), 95, 38, 14, -side * .09, false)
  if (third) {
    drawPRBlock(ctx, third.number, 72 - side * 22, 108, 40, 16, -side * .13, true)
    drawPRBlock(ctx, previous.number, 72 + side * 17, 106, 46, 17, side * .08, false)
  } else if (previous) {
    drawPRBlock(ctx, previous.number, 72 + side * (4 + seed % 4), 104, 53, 18, side * .10, false)
  }
  drawPRBlock(ctx, latest.number, 72, frontBlockY, 60, 20, -side * .045, true)
}
