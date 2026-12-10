// Ground positions are in the plaza's 1200 × 700 projection. A bounded trail
// follows the walker's actual footsteps, including the turns on a gathering route.
const maxLength = 240
const stride = 5
const directions = [[-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1]]

function initialPath(person, index, { walkable, project }) {
  let { x, depth: y, u, v } = person
  const points = [{ x, y, s: 0 }]
  let heading = (person.flip ? 4 : 0) + index % 3
  const turn = index % 2 ? 1 : -1
  for (let s = -stride; s >= -maxLength; s -= stride) {
    if (project && walkable) {
      // Start the stationary queue on the paving. Turn along its edge or
      // around a prop instead of extending a straight line through the cottage.
      let found = false
      for (const offset of [0, turn, -turn, 2 * turn, -2 * turn, 3 * turn, -3 * turn, 4]) {
        const next = (heading + offset + 8) % 8
        const [du, dv] = directions[next]
        const [tx, ty] = project(u + du, v + dv)
        const scale = stride / Math.hypot(tx - x, ty - y)
        const nu = u + du * scale, nv = v + dv * scale
        if (!walkable(nu, nv)) continue
        u = nu
        v = nv
        const position = project(u, v)
        x = position[0]
        y = position[1]
        heading = next
        found = true
        break
      }
      if (!found) break
    } else {
      x += (person.flip ? 1 : -1) * stride
    }
    points.push({ x, y, s })
  }
  return points.reverse()
}

export function createPRTrail(index, terrain = {}) {
  let path, tip, previousRecords, items = []
  return {
    update(person, records, dt = 0, regrowth = 1) {
      if (!path) {
        path = initialPath(person, index, terrain)
        tip = path.at(-1)
      } else {
        const moved = Math.hypot(person.x - tip.x, person.depth - tip.y)
        if (moved > 0) {
          tip = { x: person.x, y: person.depth, s: tip.s + moved }
          if (tip.s - path.at(-1).s >= stride) path.push(tip)
          while (path.length > 1 && path[1].s < tip.s - maxLength) path.shift()
        }
      }

      if (previousRecords !== records) {
        // Preserve the surviving items' offsets on a dequeue, so they move
        // into the vacated space instead of jumping. A new feed starts fresh.
        const removed = items.length - records.length
        const sameTail = removed >= 0 && records.every((record, i) => items[i + removed].record.number === record.number)
        let offset = 0, previousScale = 1
        items = records.map((record, i) => {
          const item = sameTail ? items[i + removed] : { distance: undefined }
          // The gap between two centers follows the half-width of each cube.
          const scale = .12 + .88 / (1 + .58 * i)
          if (i) offset += (previousScale + scale) / 2
          previousScale = scale
          item.scale = scale
          item.offset = offset
          item.record = record
          return item
        })
        previousRecords = records
      }

      const width = Math.max(15, Math.min(30, person.h * .47))
      const head = person.h * .22 + width * .56
      const reach = Math.min(maxLength, person.h * 4.8)
      // Reserve space for the next throw even when a long queue has to pack tightly.
      const leadGap = (items[1]?.offset ?? 0) * (width + 2)
      const remaining = (items.at(-1)?.offset ?? 0) - (items[1]?.offset ?? 0)
      const spacing = remaining > 0 ? Math.min(width + 2, (reach - head - leadGap) / remaining) : 0
      const ease = 1 - Math.exp(-Math.max(0, dt) / .09)
      // On replay, grow the head out from the walker, then each next cube
      // from its predecessor. Hidden cubes have no connector or hit target.
      const wave = Math.max(0, Math.min(1, regrowth)) * items.length
      const visible = wave < items.length ? items.slice(0, Math.ceil(wave)) : items
      let segment = path.length - 1, previousTarget = 0
      for (const [rank, item] of visible.entries()) {
        const target = rank ? head + leadGap + (item.offset - items[1].offset) * spacing : head
        item.distance = item.distance === undefined ? target : item.distance + (target - item.distance) * ease
        const growth = Math.min(1, wave - rank)
        const s = tip.s - item.distance + (1 - growth) * (target - previousTarget)
        previousTarget = target
        while (segment > 0 && path[segment].s > s) segment--
        const a = path[segment], b = path[segment + 1] ?? tip
        const f = b.s === a.s ? 0 : Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s)))
        item.x = a.x + (b.x - a.x) * f
        item.depth = a.y + (b.y - a.y) * f
        // A follower grows into the head position at the same pace it moves forward.
        const targetWidth = width * item.scale
        item.baseWidth = item.baseWidth === undefined ? targetWidth : item.baseWidth + (targetWidth - item.baseWidth) * ease
        item.w = growth * item.baseWidth
        item.h = item.w / 1.33
        item.y = item.depth - item.h / 2 - 1
      }
      return visible
    }
  }
}
