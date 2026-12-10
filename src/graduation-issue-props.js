// Plaza props use the same blue ink and white highlights as the PR cubes.
const ink = '#214798', blue = '#426bff', light = '#c1d8ff'
const tau = 2 * Math.PI

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
}

function disc(ctx, x, y, r, color) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, tau)
  ctx.fillStyle = color
  ctx.fill()
}

function radial(ctx, points, outer, inner, color) {
  ctx.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const angle = Math.PI * i / points - Math.PI / 2
    const r = i % 2 ? inner : outer
    const x = r * Math.cos(angle), y = r * Math.sin(angle)
    if (i) ctx.lineTo(x, y)
    else ctx.moveTo(x, y)
  }
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.stroke()
}

export function paintIssueProp(ctx, kind, x, y, size, turn = 0) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 12, size / 12)
  ctx.rotate(turn)
  ctx.lineWidth = 1.8
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.strokeStyle = ink
  if (kind === 'feature') {
    radial(ctx, 5, 12, 6.2, light)
    disc(ctx, -2, -2, 2, '#fff')
  } else if (kind === 'tune') {
    radial(ctx, 9, 12, 8.2, blue)
    disc(ctx, 0, 0, 4.2, '#fff')
  } else {
    for (const side of [-1, 1]) {
      for (const y of [-4, 0, 4]) line(ctx, side * 4, y, side * 10, y + (y === 0 ? 0 : Math.sign(y) * 2))
      line(ctx, side * 2, -6, side * 5, -12)
    }
    disc(ctx, 0, -5, 4.6, ink)
    ctx.beginPath()
    ctx.ellipse(0, 2, 6.7, 8.7, 0, 0, tau)
    ctx.fillStyle = blue
    ctx.fill()
    ctx.stroke()
    line(ctx, 0, -5, 0, 9)
    disc(ctx, -3, 0, 1.5, '#fff')
    disc(ctx, 3, 4, 1.5, '#fff')
  }
  ctx.restore()
}

export function paintIssueAction(ctx, kind, person, t) {
  const h = person.h, facing = person.flip ? -1 : 1
  const reach = Math.sin(Math.PI * t)
  ctx.save()
  ctx.translate(person.x, person.feet)
  ctx.scale(facing, 1)
  const size = Math.max(8, Math.min(16, h * .24))
  const x = h * (.56 - .29 * t)
  let y = -h * .37
  ctx.lineCap = 'round'
  ctx.strokeStyle = ink
  ctx.lineWidth = 2
  if (kind === 'stomp') {
    if (t < .62) {
      paintIssueProp(ctx, kind, h * (.5 - .48 * t / .62), -3, size, .25 * Math.sin(t * 16))
    } else {
      const spread = (t - .62) / .38
      ctx.globalAlpha *= 1 - spread
      for (let i = 0; i < 6; i++) {
        const angle = Math.PI * (1 + i / 5)
        disc(ctx, Math.cos(angle) * (8 + 19 * spread), -2 + Math.sin(angle) * (4 + 14 * spread), 2.5, blue)
      }
    }
  } else if (kind === 'bug') {
    y += h * .17 * (1 - t)
    paintIssueProp(ctx, kind, x, y, size, .24 * Math.sin(t * 15))
    const rim = x + (1 - t) * .18 * h, top = y - (1 - t) * h * .5
    line(ctx, h * .18, -h * .4, rim - size, top)
    ctx.beginPath()
    ctx.ellipse(rim, top, size * 1.23, size, -.3, 0, tau)
    ctx.fillStyle = 'rgba(210,230,255,.40)'
    ctx.fill()
    ctx.stroke()
    line(ctx, rim - size * .75, top - size * .64, rim + size * .55, top + size * .75)
    line(ctx, rim - size * .65, top + size * .69, rim + size * .7, top - size * .66)
  } else if (kind === 'feature') {
    paintIssueProp(ctx, kind, x, y - reach * h * .38, size * (1 - .42 * t), .4 * reach)
    disc(ctx, x + size, y - reach * h * .38 - size, 2 * reach, blue)
  } else {
    paintIssueProp(ctx, kind, x, y, size, t * Math.PI)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(.25 + .9 * reach)
    ctx.lineWidth = 4
    line(ctx, -h * .28, 3, -4, 0)
    ctx.beginPath()
    ctx.arc(0, 0, 5, -.85, 4.35)
    ctx.stroke()
    ctx.restore()
  }
  ctx.restore()
}
