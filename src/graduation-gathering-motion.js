import { drawIssueMark } from './graduation-delivery-art.js'

// A straight walk must miss the open interior of every planter, bench and building.
function crosses(a, b, [left, top, right, bottom]) {
  let enter = 0, exit = 1
  for (const [start, delta, low, high] of [[a.u, b.u - a.u, left, right], [a.v, b.v - a.v, top, bottom]]) {
    if (delta === 0) {
      if (start <= low || start >= high) return false
    } else {
      const first = (low - start) / delta, last = (high - start) / delta
      enter = Math.max(enter, Math.min(first, last))
      exit = Math.min(exit, Math.max(first, last))
      if (enter >= exit) return false
    }
  }
  return true
}

export function createGatheringMotion(people, { walkable, project, obstacles, size }) {
  const location = (u, v) => {
    const [x, y] = project(u, v)
    return { u, v, x, y }
  }
  const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)
  const clearPath = (a, b) => !obstacles.some(rect => crosses(a, b, rect))
  const spacing = Math.max(24, size * 0.78)
  const diagonal = distance(location(0, 0), location(1, -1))
  let corners, party

  // A shortest detour only needs to turn at corners. Cache their connections
  // once; most trips across the open promenade take the direct path.
  function route(from, to) {
    if (clearPath(from, to)) return [to]
    if (!corners) {
      corners = obstacles.flatMap(([left, top, right, bottom]) =>
        [left - 0.006, right + 0.006].flatMap(u => [top - 0.006, bottom + 0.006]
          .filter(v => walkable(u, v)).map(v => location(u, v))))
      for (const corner of corners) corner.links = corners.filter(other => other !== corner && clearPath(corner, other))
    }
    const distances = new Map([[from, 0]]), previous = new Map()
    const open = new Set([from])
    while (open.size) {
      let nearest
      for (const node of open) if (!nearest || distances.get(node) < distances.get(nearest)) nearest = node
      if (nearest === to) {
        const path = []
        for (let node = to; node !== from; node = previous.get(node)) path.unshift(node)
        return path
      }
      open.delete(nearest)
      const links = nearest === from ? corners.filter(corner => clearPath(from, corner)) : nearest.links
      for (const neighbor of clearPath(nearest, to) ? [...links, to] : links) {
        const cost = distances.get(nearest) + distance(nearest, neighbor)
        if (cost >= (distances.get(neighbor) ?? Infinity)) continue
        previous.set(neighbor, nearest)
        distances.set(neighbor, cost)
        open.add(neighbor)
      }
    }
    return null
  }

  function clear() {
    if (!party) return
    for (const { person } of party.members.values()) {
      person.wait = person.remaining = 0
    }
    party = null
  }

  function start(indices, kind = 'nearby', issueNumber) {
    if (indices.length < 2 || indices.length > 4 || new Set(indices).size !== indices.length ||
      indices.some(i => !Number.isInteger(i) || !people[i])) return false
    const ordered = indices.map(index => ({ index, from: location(people[index].u, people[index].v) }))
      .sort((a, b) => a.from.x - b.from.x)
    // Meet on one of the two paved paths. Pick the spot nearest the group
    // and give each figure its own place along a shallow arc facing inward.
    const candidates = [[0.19, 0.47], [0.35, 0.47], [0.52, 0.47], [0.7, 0.47], [0.84, 0.47], [0.33, 0.67], [0.33, 0.82]]
      .map(([u, v]) => location(u, v))
      .map(center => ({ center, cost: Math.max(...ordered.map(({ from }) => distance(from, center))) }))
      .sort((a, b) => a.cost - b.cost)
    for (const { center } of candidates) {
      const members = new Map()
      let longest = 0
      for (const [seat, { index, from }] of ordered.entries()) {
        const side = (seat - (indices.length - 1) / 2) * spacing / diagonal
        const depth = Math.abs(side) * 0.35
        const target = location(center.u + side + depth, center.v - side + depth)
        if (!walkable(target.u, target.v)) break
        const path = route(from, target)
        if (!path) break
        const length = path.reduce((sum, stop, i) => sum + distance(i ? path[i - 1] : from, stop), 0)
        longest = Math.max(longest, length)
        members.set(index, { person: people[index], path, length, leg: 0 })
      }
      if (members.size !== indices.length) continue
      clear()
      const travel = Math.max(1.2, Math.min(5.5, longest / 100))
      for (const member of members.values()) {
        member.speed = Math.max(member.person.speed * 1.4, member.length / travel)
        member.person.wait = 0
        member.person.remaining = member.length / member.speed
      }
      party = { kind, issueNumber, center, members, elapsed: 0, duration: travel + 2 }
      return true
    }
    return false
  }

  function advance(seconds) {
    if (!party || seconds <= 0) return
    party.elapsed += seconds
    for (const member of party.members.values()) {
      const { person, path, speed } = member
      let budget = seconds * speed
      while (member.leg < path.length && budget > 0) {
        const from = location(person.u, person.v), to = path[member.leg]
        const length = distance(from, to)
        const stride = Math.min(length, budget)
        const fraction = length ? stride / length : 1
        person.u += (to.u - from.u) * fraction
        person.v += (to.v - from.v) * fraction
        person.flip = to.x < from.x
        person.phase += stride / 8
        budget -= stride
        if (stride === length) member.leg++
      }
      person.remaining = Math.max(0, person.remaining - seconds)
      if (member.leg === path.length) {
        person.flip = party.center.x < path.at(-1).x
        person.remaining = 0
      }
    }
    if (party.elapsed >= party.duration) clear()
  }

  return {
    start, advance, clear,
    get active() { return Boolean(party) },
    has(index) { return party?.members.has(index) ?? false },
    // Paint on the pavement before people/props so the meeting place stays in perspective.
    paint(ctx) {
      if (!party) return
      const { center, members, duration, elapsed } = party
      ctx.save()
      ctx.globalAlpha = Math.min(1, elapsed * 3, (duration - elapsed) * 3)
      ctx.beginPath()
      ctx.ellipse(center.x, center.y + 3, spacing * members.size / 2, size * 0.16 + 6, -0.06, 0, Math.PI * 2)
      ctx.fillStyle = '#0033ff0e'
      ctx.strokeStyle = '#3456cf83'
      ctx.lineWidth = 2
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    },
    paintBubble(ctx) {
      if (!party) return
      let crown = Infinity
      for (const { person, leg, path } of party.members.values()) {
        if (leg < path.length) return
        crown = Math.min(crown, path.at(-1).y - (person.h ?? size))
      }
      ctx.save()
      ctx.translate(party.center.x, crown - 24)
      ctx.globalAlpha = Math.min(1, (party.duration - party.elapsed) * 3)
      ctx.lineWidth = 2.3
      ctx.strokeStyle = '#3456cf'
      ctx.fillStyle = '#fff'
      const issueText = party.kind === 'issue' ? '#' + party.issueNumber : ''
      ctx.font = '600 16px system-ui, sans-serif'
      const w = issueText ? Math.min(110, 19 + ctx.measureText(issueText).width / 2) : 24
      ctx.beginPath()
      ctx.moveTo(0, -14)
      ctx.arcTo(w, -14, w, 14, 11)
      ctx.arcTo(w, 14, 5, 14, 11)
      ctx.lineTo(5, 14)
      ctx.lineTo(0, 21)
      ctx.lineTo(-5, 14)
      ctx.arcTo(-w, 14, -w, -14, 11)
      ctx.arcTo(-w, -14, 0, -14, 11)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#0033ff'
      if (issueText) {
        drawIssueMark(ctx, -w + 12, 0, 5.5)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.fillText(issueText, -w + 23, 0, 2 * w - 29)
        ctx.restore()
        return
      }
      const review = party.kind === 'review'
      if (!review) {
        ctx.beginPath()
        ctx.moveTo(-6, -7)
        ctx.lineTo(-6, 7)
        ctx.moveTo(7, -6)
        ctx.quadraticCurveTo(7, 1, -6, 1)
        ctx.stroke()
      }
      for (const [x, y] of review ? [[-9, 0], [0, 0], [9, 0]] : [[-6, -7], [-6, 7], [7, -6]]) {
        ctx.beginPath()
        ctx.arc(x, y, 2.8, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
  }
}
