import { sceneMessages } from './graduation-scene-messages.js'
import { drawHeldPRBlocks, frontBlockY } from './graduation-photo-blocks.js'
import { containsFloorBlock, drawFloorPile, floorPRBlocks } from './graduation-photo-piles.js'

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

const neutralHands = [{ x: 42, y: 118, side: 1 }, { x: 102, y: 118, side: -1 }]
const handPositions = new WeakMap()

// Each outfit has a different arm span. Follow the bottom silhouette inwards
// from each edge until the rounded hand ends and a gap or the torso begins.
function carryingHands({ sheet, tile }) {
  if (!sheet.getContext) return neutralHands
  if (!handPositions.has(sheet)) handPositions.set(sheet, new Map())
  const tiles = handPositions.get(sheet)
  if (tiles.has(tile)) return tiles.get(tile)
  const scanY = 101, rows = 30
  const tileX = tile % atlasColumns * tileWidth, tileY = Math.floor(tile / atlasColumns) * tileHeight
  const pixels = sheet.getContext('2d').getImageData(tileX, tileY + scanY, tileWidth, rows).data
  const hands = neutralHands.map(hand => {
    let lowest = -1, first, last
    for (let edge = 22; edge <= 55; edge++) {
      const x = hand.side === 1 ? edge : tileWidth - 1 - edge
      let y = rows - 1
      while (y >= 0 && pixels[(y * tileWidth + x) * 4 + 3] < 150) y--
      if (lowest >= 0 && (y < lowest - 2 || y === rows - 1)) break
      if (y < 7 || y >= rows - 3) continue
      if (y > lowest) { lowest = y; first = x }
      if (y === lowest) last = x
    }
    return lowest < 0 ? hand : { x: Math.round((first + last) / 2), y: scanY + lowest - 5, side: hand.side }
  })
  tiles.set(tile, hands)
  return hands
}

export function drawPhotoFigure(ctx, seat, selected = false, records) {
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
  if (!records?.length) {
    drawGraduationFigure(ctx, sprite.sheet, sprite.tile, left, top, w, h)
    return
  }

  const hands = carryingHands(sprite)
  const tileX = sprite.tile % atlasColumns * tileWidth, tileY = Math.floor(sprite.tile / atlasColumns) * tileHeight
  ctx.save()
  ctx.beginPath()
  ctx.rect(left, top, w, h)
  for (const hand of hands) {
    ctx.roundRect(left + (hand.x - 11) * scale, top + (hand.y - 15) * scale, 22 * scale, 24 * scale, 4 * scale)
  }
  ctx.clip('evenodd')
  drawGraduationFigure(ctx, sprite.sheet, sprite.tile, left, top, w, h)
  ctx.restore()

  ctx.save()
  ctx.translate(left, top)
  ctx.scale(scale, scale)
  for (const { x, y, side } of hands) {
    // The upper sleeve drops behind the blocks, keeping the shoulder attached.
    const start = y - 15, elbowX = tileWidth / 2 - side * 34
    ctx.save()
    ctx.translate(x, start)
    ctx.transform(1, 0, (elbowX - x) / 10, (frontBlockY + 12 - start) / 10, 0, 0)
    ctx.beginPath()
    ctx.roundRect(-11, 0, 22, 10, [1, 1, 4, 4])
    ctx.clip()
    ctx.drawImage(sprite.sheet, tileX + x - 11, tileY + start, 22, 10, -11, 0, 22, 10)
    ctx.restore()
  }
  drawHeldPRBlocks(ctx, records, spriteIndex(seat.person.login))
  for (const { x, y, side } of hands) {
    // Fold the cuff and mitten inward together, around the lower corner of the front block.
    ctx.save()
    ctx.translate(tileWidth / 2 - side * 21, frontBlockY + 12)
    ctx.rotate(-side * 1.68)
    ctx.beginPath()
    ctx.roundRect(-8, -15, 16, 22, 6)
    ctx.clip()
    ctx.drawImage(sprite.sheet, tileX + x - 8, tileY + y - 15, 16, 22, -8, -15, 16, 22)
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
  let piles = []
  let memberPRs, note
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
        drawPhotoFigure(ctx, seat, seat.index === selectedIndex, memberPRs?.[seat.index])
        const pile = piles[seat.index]
        if (pile?.length) {
          const scale = seat.h / tileHeight
          ctx.save()
          ctx.translate(seat.x - tileWidth / 2 * scale, seat.y - 165 * scale)
          ctx.scale(scale, scale)
          drawFloorPile(ctx, pile)
          ctx.restore()
        }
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
  function draw(contributors, selectedIndex = -1, recordsByMember, prNote = '') {
    const rosterChanged = source !== contributors
    note = prNote
    if (rosterChanged) {
      source = contributors
      rows = arrangePhotoSeats(source, atlas)
      flat = rows.flatMap(row => row.seats)
      totals = copy.totals(source.length, source.reduce((sum, person) => sum + person.count, 0))
    }
    if (rosterChanged || memberPRs !== recordsByMember) {
      memberPRs = recordsByMember
      piles = flat.map(seat => floorPRBlocks(memberPRs?.[seat.index], spriteIndex(seat.person.login)))
    }
    paint(canvas, selectedIndex, false)
  }
  function anchor(index) {
    const seat = flat[index]
    if (!seat) return null
    return { x: seat.x / width, y: (seat.y + (frontBlockY - 165) * seat.h / tileHeight) / height }
  }
  function hit(normalizedX, normalizedY) {
    const x = normalizedX * width
    const y = normalizedY * height
    for (const seat of flat) {
      const h = seat.h
      const w = h * tileWidth / tileHeight
      const top = seat.y - h * (165 / 168)
      if (Math.abs(x - seat.x) <= w * 0.31 && y >= top + 0.016 * h && y <= seat.y + 0.012 * h) return seat.index
      const localX = (x - seat.x) * tileHeight / h + tileWidth / 2
      const localY = (y - top) * tileHeight / h
      if (containsFloorBlock(piles[seat.index], localX, localY)) return seat.index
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
  return { draw, hit, anchor, exportPng }
}
