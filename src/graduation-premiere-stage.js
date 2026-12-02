import { arrangePhotoSeats, createPhotoStage, drawDifyLogo, drawPhotoFigure } from './graduation-stage.js'
import { drawPlazaCottage, drawPlazaFloor, plazaPoint } from './graduation-plaza.js'
import { sceneMessages } from './graduation-scene-messages.js'
import { githubId } from './github.js'

const width = 1200, height = 700
const clamp = x => Math.max(0, Math.min(1, x))
const mix = (a, b, t) => a + (b - a) * t
const ease = x => x * x * (3 - 2 * x)

export function chronologicalMerges(records) {
  return [...records].sort((a, b) => Date.parse(a.mergedAt) - Date.parse(b.mergedAt) || a.number - b.number)
}

// Each PR owns one tile, even when a row has fewer cells than its neighbors.
export function logoTile(index, count) {
  const rows = Math.max(1, Math.floor(Math.sqrt(count / 2.25)))
  const row = Math.ceil((index + 1) * rows / count) - 1
  const first = Math.floor(row * count / rows), next = Math.floor((row + 1) * count / rows)
  return { x: (index - first) / (next - first), y: row / rows, w: 1 / (next - first), h: 1 / rows }
}

function drawingSurface() {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  return surface
}

function audience(seats) {
  const perRow = Math.ceil(Math.sqrt(seats.length * 2.1))
  const rows = Math.max(1, Math.ceil(seats.length / perRow))
  const h = Math.max(17, Math.min(94, 450 / Math.sqrt(Math.max(1, seats.length))))
  return seats.map(seat => {
    const index = seat.index
    const u = 0.05 + 0.87 * ((index % perRow + 0.5) / perRow)
    const v = 0.56 + 0.40 * ((Math.floor(index / perRow) + 0.5) / rows)
    const [x, y] = plazaPoint(u, v)
    return { x, y, h, sprite: seat.sprite, seat }
  })
}

export function findPremiereAuthor(record, byId, byLogin) {
  if (!record) return null
  const byName = byLogin.get(record.author?.toLowerCase())
  const id = githubId(record.authorId)
  if (!id) return byName ?? null
  return byId.get(id) ?? (byName && !githubId(byName.seat.person.githubId) ? byName : null)
}

function board(finale, logo) {
  const w = mix(300, 140, finale)
  return { x: mix(54, 530, finale), y: mix(43, 20 * height / 1040, finale),
    w, h: w * (logo?.naturalWidth ? logo.naturalHeight / logo.naturalWidth : 89 / 200) }
}

function mosaicCanvas(tiles, logo) {
  const image = document.createElement('canvas')
  image.width = 600
  image.height = Math.round(image.width * (logo?.naturalWidth ? logo.naturalHeight / logo.naturalWidth : 89 / 200))
  const ctx = image.getContext('2d')
  ctx.fillStyle = '#f9fbff'
  ctx.fillRect(0, 0, image.width, image.height)
  drawDifyLogo(ctx, logo, 0, 0, image.width)
  ctx.strokeStyle = '#687fad50'
  ctx.lineWidth = 1
  for (const t of tiles) ctx.strokeRect(t.x * image.width, t.y * image.height, t.w * image.width, t.h * image.height)
  return image
}

function paintMosaic(ctx, bounds, image, tiles, delivered, finale) {
  const { x, y, w, h } = bounds
  ctx.save()
  ctx.globalAlpha = 1 - finale
  ctx.fillStyle = '#f6f9ff'
  ctx.shadowColor = '#324f8e28'
  ctx.shadowBlur = 14
  ctx.fillRect(x - 6, y - 6, w + 12, h + 12)
  ctx.shadowBlur = 0
  ctx.fillStyle = '#e3e9f6'
  ctx.fillRect(x, y, w, h)
  ctx.globalAlpha *= 0.12
  ctx.drawImage(image, x, y, w, h)
  if (delivered) {
    const last = tiles[delivered - 1]
    ctx.globalAlpha = 1 - finale
    ctx.beginPath()
    ctx.rect(x, y, w, last.y * h)
    ctx.rect(x, y + last.y * h, (last.x + last.w) * w, last.h * h)
    ctx.clip()
    ctx.drawImage(image, x, y, w, h)
  }
  ctx.restore()
}

function ticket(ctx, x, y, number) {
  const label = '#' + number
  ctx.font = '700 21px system-ui, sans-serif'
  const w = ctx.measureText(label).width + 28, h = 36
  const bounds = { x: x - w / 2, y: y - h / 2, w, h }
  ctx.shadowColor = '#23386438'
  ctx.shadowBlur = 6
  ctx.fillStyle = '#0033ff'
  ctx.beginPath()
  ctx.roundRect(bounds.x, bounds.y, w, h, 8)
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.fillStyle = 'white'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x, y + 1)
  return bounds
}

function contains(bounds, x, y) {
  return bounds && x >= bounds.x && y >= bounds.y && x < bounds.x + bounds.w && y < bounds.y + bounds.h
}

export function createPremiereStage(canvas, { snapshot, atlas, defaultAtlas = atlas, logo }, language) {
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const backdrop = drawingSurface(), backdropCtx = backdrop.getContext('2d')
  drawPlazaFloor(backdropCtx)
  drawPlazaCottage(backdropCtx, sceneMessages[language].house)
  const crowd = audience(arrangePhotoSeats(snapshot.contributors, atlas).flatMap(row => row.seats))
  crowd.sort((a, b) => a.y - b.y)
  const byLogin = new Map(), byId = new Map()
  for (const person of crowd) {
    const login = person.seat.person.login.toLowerCase(), id = githubId(person.seat.person.githubId)
    byLogin.set(login, byLogin.has(login) ? null : person)
    if (id) byId.set(id, person)
  }
  const entrance = plazaPoint(0.77, 0.32)
  let ordered = [], tiles = [], image, photo, hitBoard, hitTicket, delivered = 0, current
  let guestAtlas = defaultAtlas, guests = [], cast = new Map()
  function setRecords(records) {
    ordered = records
    tiles = records.map((_, index) => logoTile(index, records.length))
    image = tiles.length ? mosaicCanvas(tiles, logo) : null
    cast = new Map()
    const extra = new Map(), byHandle = new Map()
    // Learn known IDs first so older records without an ID can share that outfit.
    for (const pr of records) {
      const seated = findPremiereAuthor(pr, byId, byLogin)
      if (seated) { cast.set(pr.number, seated); continue }
      if (!pr.author) continue
      const id = githubId(pr.authorId)
      if (id) {
        const handle = pr.author.toLowerCase()
        extra.set(id, { login: pr.author, githubId: id })
        byHandle.set(handle, byHandle.has(handle) && byHandle.get(handle) !== id ? null : id)
      }
    }
    for (const pr of records) {
      if (cast.has(pr.number) || !pr.author) continue
      const handle = pr.author.toLowerCase()
      const key = githubId(pr.authorId) ?? byHandle.get(handle) ?? '@' + handle
      if (!extra.has(key)) extra.set(key, { login: pr.author })
      cast.set(pr.number, { guest: extra.get(key) })
    }
    guests = [...extra.values()]
  }

  function draw(time, reduced = false) {
    ctx.drawImage(backdrop, 0, 0)
    hitTicket = null
    const n = ordered.length
    const index = Math.floor(time)
    current = ordered[index]
    const role = current && cast.get(current.number)
    const author = role?.guest ? {
      x: 398, y: 410, h: 83, sprite: guestAtlas.spriteFor(role.guest.login, 0, role.guest.githubId)
    } : role
    const phase = reduced ? 0.4 : time - index
    const finale = n && index >= n ? (reduced ? 1 : ease(clamp(time - n))) : 0
    const start = author || { x: 464, y: 490, h: 73 }
    const walk = ease(clamp(phase / 0.72))
    const fly = ease(clamp((phase - 0.72) / 0.28))
    const trip = walk * (1 - fly)
    const actorX = mix(start.x, entrance[0], trip)
    const actorY = mix(start.y, entrance[1], trip)
    if (current && !finale) {
      ctx.save()
      ctx.setLineDash([4, 11])
      ctx.strokeStyle = '#4566d696'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(actorX, actorY)
      ctx.lineTo(...entrance)
      ctx.stroke()
      ctx.restore()
    }
    const actorHeight = mix(start.h, 98, Math.sin(trip * Math.PI))
    if (finale) {
      const moving = crowd.map(p => ({
        x: mix(p.x, p.seat.x * width / 1800, finale),
        y: mix(p.y, p.seat.y * height / 1040, finale),
        h: mix(p.h, p.seat.h * height / 1040, finale), sprite: p.sprite
      })).sort((a, b) => a.y - b.y)
      for (const person of moving) drawPhotoFigure(ctx, person)
    } else {
      // Only the courier changes depth during a shot. The audience stays sorted.
      const bounce = reduced ? 0 : Math.sin(trip * Math.PI * 8) ** 2 * 4
      let actor = author && { x: actorX, y: actorY - bounce, h: actorHeight, sprite: author.sprite }
      for (const person of crowd) {
        if (actor && actorY <= person.y) { drawPhotoFigure(ctx, actor); actor = null }
        if (person !== author) drawPhotoFigure(ctx, person)
      }
      if (actor) drawPhotoFigure(ctx, actor)
    }

    // Crossfade to the actual photograph once the moving figures reach their ranked seats.
    if (finale > 0.72) {
      if (!photo) {
        photo = drawingSurface()
        createPhotoStage(photo, atlas, snapshot, logo, language).draw(snapshot.contributors)
      }
      ctx.globalAlpha = (finale - 0.72) / 0.28
      ctx.drawImage(photo, 0, 0, width, height)
      ctx.globalAlpha = 1
    }
    hitBoard = board(finale, logo)
    delivered = Math.min(n, index)
    if (image && n) paintMosaic(ctx, hitBoard, image, tiles, delivered, finale)
    else drawDifyLogo(ctx, logo, hitBoard.x, hitBoard.y, hitBoard.w)
    if (!current) return
    const cell = tiles[index]
    const x = mix(fly ? entrance[0] : actorX, hitBoard.x + (cell.x + cell.w / 2) * hitBoard.w, fly)
    const y = mix((fly ? entrance[1] : actorY) - actorHeight - 20, hitBoard.y + (cell.y + cell.h / 2) * hitBoard.h, fly) - Math.sin(fly * Math.PI) * 65
    hitTicket = ticket(ctx, x, y, current.number)
  }
  function recordAt(x, y) {
    if (contains(hitTicket, x, y)) return current
    if (!contains(hitBoard, x, y)) return null
    const u = (x - hitBoard.x) / hitBoard.w, v = (y - hitBoard.y) / hitBoard.h
    const index = tiles.findIndex(cell => contains(cell, u, v))
    return index >= 0 && index < delivered ? ordered[index] : null
  }
  return { setRecords, draw, recordAt, get guests() { return guests }, setGuestAtlas(next) { guestAtlas = next } }
}
