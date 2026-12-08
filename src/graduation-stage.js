import { sceneMessages } from './graduation-scene-messages.js'

// Coordinates describe the entire photograph, independent of its display size.
const width = 1800
const height = 1040
const tileWidth = 144
const tileHeight = 168
const atlasColumns = 8
const atlasCount = 48

export function spriteIndex(login, index = 0) {
  let hash = 2166136261
  for (const character of String(login || index).toLowerCase()) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  }
  return (hash >>> 0) % atlasCount
}

export function drawGraduationFigure(ctx, sprites, tile, x, y, w, h) {
  ctx.drawImage(sprites, tile % atlasColumns * tileWidth, Math.floor(tile / atlasColumns) * tileHeight,
    tileWidth, tileHeight, x, y, w, h)
}

export function drawPortrait(canvas, { sheet, tile }) {
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  drawGraduationFigure(ctx, sheet, tile, 0, 0, canvas.width, canvas.height)
}

export function drawDifyLogo(ctx, logo, x, y, width) {
  if (logo?.naturalWidth) ctx.drawImage(logo, x, y, width, width * logo.naturalHeight / logo.naturalWidth)
}

// Front rows fill first. Inside a row, the nearest available seat to its
// center fills first, with equal-distance seats taken from left to right.
export function arrangePhotoSeats(contributors, atlas) {
  if (!contributors.length) return []
  const rowCount = contributors.length <= 4 ? 1 : Math.ceil(Math.sqrt(contributors.length / 4.25))
  const sizes = Array.from({ length: rowCount }, () => Math.floor(contributors.length / rowCount))
  for (let i = 0; i < contributors.length % rowCount; i++) sizes[rowCount - 1 - i]++
  // An odd front row puts the first author on the photograph's centerline.
  if (rowCount > 1 && sizes[0] % 2 === 0) {
    sizes[0]--
    sizes[rowCount - 1]++
  }
  const frontY = 905
  const pitch = Math.min(220, 1575 / (Math.max(...sizes) - 0.45))
  const riserGap = Math.min(16, 225 / rowCount)
  const figureHeight = Math.min(270, pitch * 1.13, (680 - (rowCount - 1) * riserGap) / rowCount)
  let index = 0
  return sizes.map((size, row) => {
    const depth = row / Math.max(1, rowCount - 1)
    const baseline = frontY - row * (figureHeight + riserGap)
    const gap = pitch * (1 - 0.07 * depth)
    const h = figureHeight * (1 - 0.07 * depth)
    const seats = Array.from({ length: size }, (_, col) => {
      const offset = col - (size - 1) / 2
      return {
        col,
        offset,
        x: width / 2 + offset * gap,
        y: baseline - Math.min(14, h * 0.06) * ((2 * offset) / Math.max(1, size)) ** 2,
        h,
        row,
        depth
      }
    }).sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset) || a.offset - b.offset)
    for (const seat of seats) {
      seat.index = index
      seat.person = contributors[index]
      seat.sprite = atlas.spriteFor(seat.person.login, index, seat.person.githubId)
      index++
    }
    return { baseline, depth, seats }
  })
}

function gradient(ctx, y, end, top, bottom) {
  const paint = ctx.createLinearGradient(0, y, 0, end)
  paint.addColorStop(0, top)
  paint.addColorStop(1, bottom)
  return paint
}

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  ctx.fill()
}

function text(ctx, content, x, y, font, color, align = 'left', limit) {
  ctx.font = font
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  if (limit) ctx.fillText(content, x, y, limit)
  else ctx.fillText(content, x, y)
}

function bunting(ctx, start, end) {
  const curve = t => [start + (end - start) * t, 24 + 158 * t * (1 - t)]
  ctx.beginPath()
  for (let i = 0; i <= 30; i++) {
    const [x, y] = curve(i / 30)
    if (!i) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.strokeStyle = '#6274a484'
  ctx.lineWidth = 2
  ctx.stroke()
  const colors = ['#b2a2f1', '#ffbf91', '#6582e8', '#fcf3db', '#7fb8b9']
  for (let i = 1; i < 11; i++) {
    const t = i / 12
    const [x, y] = curve(t)
    const [u, v] = curve(t + 0.034)
    ctx.fillStyle = colors[i % colors.length]
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(u, v)
    ctx.lineTo((x + u) / 2 + 4, (y + v) / 2 + 18)
    ctx.closePath()
    ctx.fill()
  }
}

function sky(ctx, logo, title, titleFont) {
  ctx.fillStyle = gradient(ctx, 0, height, '#d6eaff', '#f4eeff')
  ctx.fillRect(0, 0, width, height)
  const light = ctx.createRadialGradient(920, 210, 10, 920, 210, 870)
  light.addColorStop(0, '#fff5e8e0')
  light.addColorStop(1, '#ffefd900')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, width, height)
  for (const [x, y, rx, ry] of [
    [300, 192, 130, 14],
    [424, 181, 83, 11],
    [1510, 250, 125, 10],
    [1620, 244, 90, 11]
  ]) {
    ellipse(ctx, x, y, rx, ry, '#ffffff64')
  }
  bunting(ctx, -75, 540)
  bunting(ctx, 1260, 1875)
  ctx.fillStyle = '#b9cdee'
  ctx.beginPath()
  ctx.moveTo(0, 342)
  ctx.bezierCurveTo(190, 241, 360, 320, 580, 355)
  ctx.bezierCurveTo(790, 389, 1005, 285, 1200, 316)
  ctx.bezierCurveTo(1440, 365, 1560, 254, 1800, 283)
  ctx.lineTo(width, height)
  ctx.lineTo(0, height)
  ctx.fill()
  ctx.fillStyle = '#d6ddf5'
  ctx.beginPath()
  ctx.moveTo(0, 382)
  ctx.bezierCurveTo(242, 290, 398, 375, 650, 410)
  ctx.bezierCurveTo(970, 454, 1210, 298, 1510, 352)
  ctx.quadraticCurveTo(1720, 391, 1800, 357)
  ctx.lineTo(width, height)
  ctx.lineTo(0, height)
  ctx.fill()

  const logoWidth = 210
  drawDifyLogo(ctx, logo, (width - logoWidth) / 2, 20, logoWidth)
  text(ctx, title, width / 2, 152, titleFont, '#283b6c', 'center', 1100)
}

// Each riser has gently curved corners and a lip. Its rear edge sits behind
// the preceding row, and feet land on the top plane rather than its fascia.
function riser(ctx, row, topWidth) {
  const { baseline: y, depth } = row
  const floorY = y + 21
  const left = (width - topWidth) / 2
  const right = width - left
  const lip = 18 + (1 - depth) * 9
  const path = () => {
    ctx.beginPath()
    ctx.moveTo(left, floorY - 25)
    ctx.quadraticCurveTo(width / 2, floorY + 21, right, floorY - 25)
  }
  path()
  ctx.lineTo(right, floorY - 25 + lip)
  ctx.quadraticCurveTo(width / 2, floorY + 21 + lip, left, floorY - 25 + lip)
  ctx.closePath()
  ctx.fillStyle = gradient(ctx, floorY - 22, floorY + lip + 4, '#8b9ed2', '#a8b9df')
  ctx.fill()
  path()
  ctx.lineTo(right - 61, y - 79)
  ctx.quadraticCurveTo(width / 2, y - 47, left + 61, y - 79)
  ctx.closePath()
  ctx.fillStyle = gradient(ctx, y - 80, floorY + 5, '#d6ddf5', '#ecf1fa')
  ctx.fill()
  path()
  ctx.strokeStyle = '#eff4ff'
  ctx.lineWidth = 3
  ctx.stroke()
}

// Foreground first. Each extra block fills a different gap between the two arms.
const heldBlocks = [
  { x: 5, y: 115, w: 22, angle: 0.11 },
  { x: -14, y: 110, w: 18, angle: -0.42 },
  { x: 18, y: 105, w: 17, angle: 0.37 },
  { x: 0, y: 100, w: 16, angle: -0.18 },
  { x: -17, y: 97, w: 13, angle: 0.28 }
]

// Toy colors echo the flags over the class photo.
const blockColors = [
  ['#bfd1ff', '#627cb4'], ['#c2b5ef', '#8675b5'], ['#ffcfac', '#ad7c69'],
  ['#a5cbef', '#5f85ae'], ['#fae6bc', '#b2986f']
]

function drawPRBlock(ctx, w, [face, edge], number) {
  const h = w * 0.94, left = -w / 2, top = -h / 2, depth = w * 0.24
  ctx.lineJoin = 'round'
  ctx.lineWidth = 1
  ctx.strokeStyle = edge
  // The exposed side and lit top give each piece the thickness of a toy block.
  ctx.fillStyle = edge
  ctx.beginPath()
  ctx.moveTo(left, top)
  ctx.lineTo(left + depth, top - depth)
  ctx.lineTo(-left + depth, top - depth)
  ctx.lineTo(-left + depth, -top - depth)
  ctx.lineTo(-left, -top)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(left, top)
  ctx.lineTo(left + depth, top - depth)
  ctx.lineTo(-left + depth, top - depth)
  ctx.lineTo(-left, top)
  ctx.closePath()
  ctx.fillStyle = face
  ctx.fill()
  ctx.fillStyle = '#ffffff88'
  ctx.fill()
  ctx.beginPath()
  ctx.roundRect(left, top, w, h, 2)
  ctx.fillStyle = face
  ctx.fill()
  ctx.stroke()
  if (number) {
    text(ctx, 'PR', 0, -4, 'bold 6px system-ui, sans-serif', '#526aa4', 'center')
    text(ctx, '#' + number, 0, 4, 'bold 6.5px ui-monospace, monospace', '#283b6c', 'center', w - 2)
  } else {
    text(ctx, 'PR', 0, 0, 'bold 8px system-ui, sans-serif', '#38476c', 'center', w - 4)
  }
}

// Only the outer lower sleeves and hands move. Both come from the contributor's own tile.
const forearms = [{ x: 22, inward: 1 }, { x: 94, inward: -1 }]
const elbowY = 99, armWidth = 28, armHeight = 29, sleeveHeight = 12

export function drawPhotoFigure(ctx, seat, selected = false, stack) {
  const { x, y, h, sprite } = seat
  const scale = h / tileHeight, w = scale * tileWidth
  const left = x - w / 2, top = y - scale * 165
  ellipse(ctx, x + 1, y - 1, w * 0.29, h * 0.043, '#5a65863b')
  if (selected) {
    ctx.lineWidth = 4
    ctx.strokeStyle = '#134bff'
    ctx.beginPath()
    ctx.ellipse(x, y - 2, w * 0.38, h * 0.056, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  if (!stack?.count) {
    drawGraduationFigure(ctx, sprite.sheet, sprite.tile, left, top, w, h)
    return
  }

  ctx.save()
  ctx.beginPath()
  ctx.rect(left, top, w, h)
  for (const arm of forearms) ctx.rect(left + arm.x * scale, top + elbowY * scale, armWidth * scale, armHeight * scale)
  ctx.clip('evenodd')
  drawGraduationFigure(ctx, sprite.sheet, sprite.tile, left, top, w, h)
  ctx.restore()

  ctx.save()
  ctx.translate(left, top)
  ctx.scale(scale, scale)
  const seed = spriteIndex(seat.person.login), side = seed % 5 < 2 ? -1 : 1
  const count = Math.min(heldBlocks.length, stack.count)
  for (let i = count - 1; i >= 0; i--) {
    const block = heldBlocks[i]
    ctx.save()
    const offset = (seed * (i + 1)) % 7 - 3
    ctx.translate(tileWidth / 2 + side * block.x + offset, block.y + (seed >> i) % 5 - 2)
    ctx.rotate(side * block.angle + offset * 0.05)
    const color = i ? 1 + (seed + i) % (blockColors.length - 1) : 0
    drawPRBlock(ctx, block.w, blockColors[color], i === 0 && h >= 90 ? stack.number : null)
    ctx.restore()
  }
  const tileX = sprite.tile % atlasColumns * tileWidth, tileY = Math.floor(sprite.tile / atlasColumns) * tileHeight
  for (const arm of forearms) {
    ctx.save()
    // Bend the sleeve continuously from its attached elbow, keeping the mitten round.
    ctx.translate(arm.x, elbowY)
    const reach = arm.inward * 0.95, lift = 0.74
    ctx.save()
    ctx.transform(1, 0, reach, lift, 0, 0)
    ctx.drawImage(sprite.sheet, tileX + arm.x, tileY + elbowY, armWidth, sleeveHeight, 0, 0, armWidth, sleeveHeight)
    ctx.restore()
    ctx.drawImage(sprite.sheet, tileX + arm.x, tileY + elbowY + sleeveHeight, armWidth, armHeight - sleeveHeight,
      reach * sleeveHeight, lift * sleeveHeight, armWidth, armHeight - sleeveHeight)
    ctx.restore()
  }
  ctx.restore()
}

function selection(ctx, seat) {
  const label = '@' + seat.person.login
  ctx.font = 'bold 22px "Helvetica Neue", sans-serif'
  const w = Math.min(420, ctx.measureText(label).width + 30)
  const x = Math.max(w / 2 + 10, Math.min(width - w / 2 - 10, seat.x))
  const y = seat.y + 17
  ctx.fillStyle = '#284fe7'
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y - 2, w, 32, 16)
  ctx.fill()
  text(ctx, label, x, y + 14, 'bold 22px "Helvetica Neue", sans-serif', '#fff', 'center', w - 17)
}

export function drawPhotoBackdrop(ctx, logo, title, language) {
  const titleFont = language === 'en' ? 'italic 64px Georgia, serif' : '64px serif'
  sky(ctx, logo, title, titleFont)
  ctx.fillStyle = gradient(ctx, 300, 985, '#c4d2ef', '#c6cdeb')
  ctx.beginPath()
  ctx.moveTo(0, 490)
  ctx.quadraticCurveTo(width / 2, 359, width, 465)
  ctx.lineTo(width, height)
  ctx.lineTo(0, height)
  ctx.fill()
}

export function drawPhotoRiser(ctx, row) {
  riser(ctx, row, 1670 + (1 - row.depth) * 105)
}

// hit() accepts normalized coordinates.
// draw() takes contributors in descending commit count, already tie-broken.
export function createPhotoStage(canvas, atlas, snapshot, logo, language = 'en') {
  const copy = sceneMessages[language]
  const title = copy.photoTitle(snapshot.tag.replace(/^v/, ''))
  canvas.lang = language
  canvas.width = width
  canvas.height = height
  let source = []
  let rows = []
  let flat = []
  let stacks, note
  let totals = copy.totals(0, 0)
  function paint(target, selectedIndex, download) {
    const ctx = target.getContext('2d')
    ctx.save()
    ctx.scale(target.width / width, target.height / height)
    drawPhotoBackdrop(ctx, logo, title, language)
    const orderedRows = [...rows].reverse()
    for (const row of orderedRows) {
      drawPhotoRiser(ctx, row)
      for (const seat of row.seats) {
        drawPhotoFigure(ctx, seat, seat.index === selectedIndex, stacks?.[seat.index])
      }
    }
    if (flat[selectedIndex]) selection(ctx, flat[selectedIndex])
    const rule = 973
    ctx.fillStyle = '#f6f6f0'
    ctx.fillRect(0, rule, width, height - rule)
    ctx.fillStyle = '#a8b3bf'
    ctx.fillRect(0, rule, width, 1)
    text(ctx, totals, 46, note ? 995 : 1008, 'bold 23px system-ui, sans-serif', '#283846', 'left', 860)
    if (note) text(ctx, note, 46, 1022, '17px system-ui, sans-serif', '#384b5c', 'left', 860)
    const { repository, base, tag, compareUrl } = snapshot
    const range = base === null ? tag : `${base} → ${tag}`
    const attribution = download ? compareUrl.replace('https://', '') : `${repository}   /   ${range}`
    text(ctx, attribution, width - 46, 1008, '19px Menlo, monospace', '#384b5c', 'right', 800)
    ctx.restore()
  }
  function draw(contributors, selectedIndex = -1, prStacks, prNote = '') {
    stacks = prStacks
    note = prNote
    if (source !== contributors) {
      source = contributors
      rows = arrangePhotoSeats(source, atlas)
      flat = rows.flatMap(row => row.seats)
      totals = copy.totals(source.length, source.reduce((sum, person) => sum + person.count, 0))
    }
    paint(canvas, selectedIndex, false)
  }
  function hit(normalizedX, normalizedY) {
    const x = normalizedX * width
    const y = normalizedY * height
    for (const seat of flat) {
      const h = seat.h
      const w = h * tileWidth / tileHeight
      const top = seat.y - h * (165 / 168)
      if (Math.abs(x - seat.x) <= w * 0.31 && y >= top + 0.016 * h && y <= seat.y + 0.012 * h) return seat.index
    }
    return -1
  }
  function exportPng() {
    const output = document.createElement('canvas')
    output.lang = language
    output.width = width * 2
    output.height = height * 2
    paint(output, -1, true)
    return new Promise((resolve, reject) => {
      output.toBlob(blob => blob ? resolve(blob) : reject(new Error(copy.exportError)), 'image/png')
    })
  }
  return { draw, hit, exportPng }
}
