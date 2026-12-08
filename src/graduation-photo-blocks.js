// In the figure atlas, the folded hands meet just below this point on the torso.
export const frontBlockY = 120

// Colors match the Dify brand and panel in tokens.css.
const brand = '#0033ff'
const white = '#fff'

function drawBlock(ctx, number, x, y, width, height, tilt, front) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(tilt)
  ctx.fillStyle = front ? brand : white
  ctx.fillRect(-width / 2, -height / 2, width, height)
  ctx.strokeStyle = front ? '#0028cb' : brand
  ctx.lineWidth = 1
  ctx.strokeRect(-width / 2 + .5, -height / 2 + .5, width - 1, height - 1)
  ctx.fillStyle = front ? white : brand
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 13px ui-monospace, monospace'
  ctx.fillText('#' + number, 0, front ? -2 : -.5, width - 13)
  ctx.restore()
}

export function drawHeldPRBlocks(ctx, records, seed) {
  const [latest, previous] = records
  if (!latest) return
  const side = seed % 2 ? -1 : 1
  if (previous) {
    // Let the previous PR peek out behind the latest, leaving its number visible.
    drawBlock(ctx, previous.number, 72 + side * (4 + seed % 4), 104, 53, 18, side * .10, false)
  }
  drawBlock(ctx, latest.number, 72, frontBlockY, 60, 20, -side * .045, true)
}
