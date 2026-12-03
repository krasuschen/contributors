import { arrangePhotoSeats, createPhotoStage, drawDifyLogo, drawPhotoFigure, drawPhotoRiser } from './graduation-stage.js'
import { createPlazaCottage, drawPlazaFloor, plazaPoint } from './graduation-plaza.js'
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
  const rows = Math.ceil(seats.length / perRow) || 1
  const h = Math.max(17, Math.min(94, 450 / Math.sqrt(Math.max(1, seats.length))))
  return seats.map(seat => {
    const index = seat.index
    const u = 0.05 + 0.87 * ((index % perRow + 0.5) / perRow)
    const v = 0.39 + 0.30 * ((Math.floor(index / perRow) + 0.5) / rows)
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

function board(finale, logo, wide = 300) {
  const w = mix(wide, 140, finale)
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

const shots = {
  opening: { zoom: 1, left: 0, top: 0, board: 306, actor: 152 },
  merge: { zoom: 1.31, left: -243, top: -42, board: 326, actor: 176 },
  reveal: { zoom: 1.12, left: -91, top: -9, board: 438, actor: 160 }
}

function cameraPoint(shot, x, y) {
  return { x: x * shot.zoom + shot.left, y: y * shot.zoom + shot.top }
}

function performer(shot, slot, count, phase, sprite, reduced) {
  const layout = shots[shot]
  const center = count === 1 ? 0 : slot / (count - 1) - 0.5
  const spread = Math.min(805, (count - 1) * 290)
  const mark = width / 2 + center * spread
  const step = reduced ? 1 : ease(clamp((phase + .16 - slot * .045) / .53))
  // Each actor has a distinct lane; numbers and names remain readable as they move.
  const travel = (1 - step) * (center || -0.2) * (shot === 'opening' ? 184 : 108)
  const turn = shot === 'merge' ? Math.sin(step * Math.PI / 2) * 34 : 0
  const x = mark + travel + turn
  const y = 574 - Math.abs(center) * (shot === 'merge' ? 108 : 43) - (1 - step) * 56
  const h = layout.actor * (.84 + .16 * step)
  const bounce = reduced ? 0 : Math.abs(Math.sin(step * Math.PI * 3)) * 7
  return { x, y: y - bounce, h, mark, sprite }
}

function routePoint(start, end, t, lift) {
  return { x: mix(start.x, end.x, t), y: mix(start.y, end.y, t) - 4 * t * (1 - t) * lift }
}

function drawRoute(ctx, start, end, progress, lift) {
  const control = routePoint(start, end, .5, 2 * lift)
  ctx.lineWidth = 2.5
  ctx.strokeStyle = '#3d61cc55'
  ctx.setLineDash([4, 9])
  ctx.beginPath()
  ctx.moveTo(start.x, start.y)
  ctx.quadraticCurveTo(control.x, control.y, end.x, end.y)
  ctx.stroke()
  ctx.setLineDash([])
  const p = routePoint(start, end, progress, lift)
  ctx.fillStyle = '#3b65dc'
  ctx.beginPath()
  ctx.arc(p.x, p.y, 4, 0, Math.PI * 2)
  ctx.fill()
  return p
}

function drawFragment(ctx, image, cell, point, size) {
  const h = size * .83
  ctx.save()
  ctx.translate(point.x, point.y)
  ctx.rotate(-.12)
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#345ed8'
  ctx.lineWidth = 2
  ctx.fillRect(-size / 2, -h / 2, size, h)
  ctx.drawImage(image, cell.x * image.width, cell.y * image.height,
    cell.w * image.width, cell.h * image.height, -size / 2, -h / 2, size, h)
  ctx.strokeRect(-size / 2, -h / 2, size, h)
  ctx.restore()
}

function actorCard(ctx, x, record, maxWidth) {
  const w = Math.min(242, maxWidth - 12), h = 76
  const bounds = { x: x - w / 2, y: 602, w, h }
  ctx.beginPath()
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#a8bbed'
  ctx.lineWidth = 2
  ctx.roundRect(bounds.x, bounds.y, w, h, 14)
  ctx.fill()
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#1144d5'
  ctx.font = '700 31px system-ui, sans-serif'
  ctx.fillText('#' + record.number, x, record.author ? 626 : 641, w - 16)
  if (record.author) {
    ctx.fillStyle = '#354467'
    ctx.font = '600 22px system-ui, sans-serif'
    let name = '@' + record.author
    if (ctx.measureText(name).width > w - 16) {
      while (name.length > 1 && ctx.measureText(name + '…').width > w - 16) name = name.slice(0, -1)
      name += '…'
    }
    ctx.fillText(name, x, 656)
  }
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
  const cottage = createPlazaCottage(language)
  backdropCtx.drawImage(cottage.image, cottage.x, cottage.y)
  const crowd = audience(arrangePhotoSeats(snapshot.contributors, atlas).flatMap(row => row.seats))
  crowd.sort((a, b) => a.y - b.y)
  const byLogin = new Map(), byId = new Map()
  for (const person of crowd) {
    const login = person.seat.person.login.toLowerCase(), id = githubId(person.seat.person.githubId)
    byLogin.set(login, byLogin.has(login) ? null : person)
    if (id) byId.set(id, person)
  }
  const [doorX, doorY] = plazaPoint(0.77, 0.32, 18)
  const set = drawingSurface()
  let ordered = [], chapters = [], tiles = [], image, photo, hitBoard, hits = [], delivered = 0
  let cachedChapter, cottageShot
  let guestAtlas = defaultAtlas, guests = [], cast = new Map()
  function setRecords(records, groups) {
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
    chapters = groups.map((group, i) => {
      const actors = [], present = new Set()
      for (const index of group.featured) {
        const role = cast.get(records[index].number)
        const who = role?.guest ?? role
        if (who && present.has(who)) continue
        actors.push({ index, record: records[index], role })
        present.add(who)
        if (actors.length === 4) break
      }
      const shot = i === 0 ? 'opening' : i === groups.length - 1 ? 'reveal' : 'merge'
      return { start: group.start, end: group.end, shot, actors, present }
    })
    cachedChapter = null
    hits = []
  }

  function sceneFor(chapter) {
    if (cachedChapter === chapter) return set
    const frame = set.getContext('2d'), shot = shots[chapter.shot]
    frame.save()
    frame.translate(shot.left, shot.top)
    frame.scale(shot.zoom, shot.zoom)
    frame.drawImage(backdrop, 0, 0)
    for (const person of crowd) if (!chapter.present.has(person)) drawPhotoFigure(frame, person)
    frame.restore()
    frame.save()
    frame.scale(width / 1800, height / 1040)
    drawPhotoRiser(frame, { baseline: 848, depth: .1 })
    frame.restore()
    cachedChapter = chapter
    return set
  }

  function castPositions(chapter, phase, reduced) {
    return chapter.actors.map(({ role }, i) => {
      const sprite = role?.guest ? guestAtlas.spriteFor(role.guest.login, i, role.guest.githubId) : role?.sprite
      return performer(chapter.shot, i, chapter.actors.length, phase, sprite, reduced)
    })
  }

  function showcase(chapter, phase, reduced) {
    const shot = shots[chapter.shot]
    cottageShot = shot
    ctx.drawImage(sceneFor(chapter), 0, 0)
    hitBoard = board(0, logo, shot.board)
    const arrival = ease(clamp((phase - .22) / .7))
    delivered = chapter.start + Math.floor((chapter.end - chapter.start) * arrival)
    paintMosaic(ctx, hitBoard, image, tiles, delivered, 0)
    const poses = castPositions(chapter, phase, reduced)
    const door = cameraPoint(shot, doorX, doorY)
    const destinations = []
    chapter.actors.forEach(({ index }, i) => {
      const pose = poses[i], cell = tiles[index]
      const hand = { x: pose.x + pose.h * .28, y: pose.y - pose.h * .53 }
      const tile = { x: hitBoard.x + (cell.x + cell.w / 2) * hitBoard.w, y: hitBoard.y + (cell.y + cell.h / 2) * hitBoard.h }
      const t = clamp((phase - i * .035) / .84)
      let flight
      if (chapter.shot === 'merge' && t < .52) flight = drawRoute(ctx, hand, door, ease(t / .52), 28 + i * 13)
      else {
        const viaDoor = chapter.shot === 'merge'
        flight = drawRoute(ctx, viaDoor ? door : hand, tile, ease(viaDoor ? (t - .52) / .48 : t), 30 + i * 16)
      }
      destinations.push(flight)
    })
    for (const pose of poses) if (pose.sprite) drawPhotoFigure(ctx, pose, true)
    chapter.actors.forEach(({ index, record }, i) => {
      const pose = poses[i], flight = destinations[i]
      let fragment
      if (phase < .93) {
        const size = mix(34, 14, phase)
        drawFragment(ctx, image, tiles[index], flight, size)
        fragment = { x: flight.x - size / 2, y: flight.y - size / 2, w: size, h: size }
      }
      const card = actorCard(ctx, pose.mark, record, width / poses.length)
      const body = pose.sprite && { x: pose.x - pose.h * .33, y: pose.y - pose.h, w: pose.h * .66, h: pose.h }
      hits.push({ record, card, body, fragment })
    })
  }

  function finale(last, fraction) {
    cottageShot = fraction > .55 ? null : shots.opening
    ctx.drawImage(backdrop, 0, 0)
    const poses = castPositions(last, 1, true), shot = shots[last.shot]
    const active = new Map(last.actors.map(({ role }, i) => [role, poses[i]]))
    const moving = crowd.map(person => {
      const start = active.get(person) ?? cameraPoint(shot, person.x, person.y)
      return {
        x: mix(start.x, person.seat.x * width / 1800, fraction),
        y: mix(start.y, person.seat.y * height / 1040, fraction),
        h: mix(start.h ?? person.h * shot.zoom, person.seat.h * height / 1040, fraction),
        sprite: person.sprite
      }
    }).sort((a, b) => a.y - b.y)
    for (const person of moving) drawPhotoFigure(ctx, person)
    if (fraction > .55) {
      if (!photo) {
        photo = drawingSurface()
        createPhotoStage(photo, atlas, snapshot, logo, language).draw(snapshot.contributors)
      }
      ctx.globalAlpha = (fraction - .55) / .45
      ctx.drawImage(photo, 0, 0, width, height)
      ctx.globalAlpha = 1
    }
    hitBoard = board(fraction, logo, shot.board)
    delivered = ordered.length
    paintMosaic(ctx, hitBoard, image, tiles, delivered, fraction)
  }

  function draw(cursor, reduced = false) {
    hits = []
    if (!chapters.length) {
      cottageShot = shots.opening
      ctx.drawImage(backdrop, 0, 0)
      for (const person of crowd) drawPhotoFigure(ctx, person)
      hitBoard = null
      delivered = 0
      drawDifyLogo(ctx, logo, 54, 43, 300)
      return
    }
    const index = Math.max(0, Math.floor(cursor))
    if (index >= chapters.length) finale(chapters.at(-1), reduced ? 1 : ease(clamp(cursor - chapters.length)))
    else showcase(chapters[index], reduced ? .64 : clamp(cursor - index), reduced)
  }

  function recordAt(x, y) {
    for (const { card, body, fragment, record } of hits) {
      if (contains(card, x, y) || contains(body, x, y) || contains(fragment, x, y)) return record
    }
    if (!contains(hitBoard, x, y)) return null
    const u = (x - hitBoard.x) / hitBoard.w, v = (y - hitBoard.y) / hitBoard.h
    const index = tiles.findIndex(cell => contains(cell, u, v))
    return index >= 0 && index < delivered ? ordered[index] : null
  }
  function houseAt(x, y) {
    return Boolean(cottageShot) && cottage.contains((x - cottageShot.left) / cottageShot.zoom,
      (y - cottageShot.top) / cottageShot.zoom)
  }

  return { setRecords, draw, recordAt, houseAt, get guests() { return guests }, setGuestAtlas(next) { guestAtlas = next } }
}
