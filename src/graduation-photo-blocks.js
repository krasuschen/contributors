// Canvas uses the same brand, panel and ink colors as the page in tokens.css.
const brand = '#0033ff'
const paper = '#fff'
const ink = '#101736'

export function drawContributorBlock(ctx, { member, blue, x, y, w, h }, records = [], selected = false) {
  ctx.save()
  ctx.translate(x, y)
  ctx.fillStyle = blue ? brand : paper
  ctx.fillRect(0, 0, w, h)

  const edge = selected ? h * .065 : h * .022
  ctx.lineWidth = edge
  ctx.strokeStyle = selected ? ink : blue ? brand : '#dce2f0'
  ctx.strokeRect(edge / 2, edge / 2, w - edge, h - edge)
  if (selected) {
    ctx.strokeStyle = paper
    ctx.lineWidth = edge / 2
    const inset = edge + ctx.lineWidth / 2
    ctx.strokeRect(inset, inset, w - 2 * inset, h - 2 * inset)
  }

  const [latest, previous] = records
  const available = w * .9
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = blue ? paper : ink
  ctx.font = `650 ${h * .34}px system-ui, sans-serif`
  ctx.fillText('@' + member.login, w / 2, h * (latest ? .34 : .5), available)
  if (latest) {
    ctx.fillStyle = blue ? paper : brand
    ctx.font = `500 ${h * .27}px ui-monospace, "SFMono-Regular", Consolas, monospace`
    if (previous) {
      ctx.fillText('#' + latest.number, w / 2 - available / 4, h * .72, available * .47)
      ctx.fillText('#' + previous.number, w / 2 + available / 4, h * .72, available * .47)
    } else {
      ctx.fillText('#' + latest.number, w / 2, h * .72, available)
    }
  }
  ctx.restore()
}
