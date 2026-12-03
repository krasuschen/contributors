export const SNAKE_GRID = {
  cols: 21,
  rows: 15,
  cellSize: 1.65
}

// Keep the arena crisp and playable even when 100+ contributors are in the plaza;
// overflow figures line up outside the glowing fence to cheer on the train.
export const MAX_ARENA_ACTORS = 42

export const DIRECTIONS = {
  up: { dx: 0, dy: -1, yaw: Math.PI, opposite: 'down' },
  down: { dx: 0, dy: 1, yaw: 0, opposite: 'up' },
  left: { dx: -1, dy: 0, yaw: -Math.PI / 2, opposite: 'right' },
  right: { dx: 1, dy: 0, yaw: Math.PI / 2, opposite: 'left' }
}

export function gridToWorld(gx, gy, grid = SNAKE_GRID) {
  return {
    x: (gx - (grid.cols - 1) / 2) * grid.cellSize,
    z: (gy - (grid.rows - 1) / 2) * grid.cellSize
  }
}

export function playerStepInterval(length) {
  return Math.max(0.145, 0.22 - Math.max(0, length - 1) * 0.0025)
}

// Free figures start wandering randomly once the train grows, always strictly slower than the player.
export function roamStepInterval(length) {
  if (length <= 1) return Infinity
  const speedRatio = Math.min(0.58, 0.24 + (length - 2) * 0.035)
  return playerStepInterval(length) / speedRatio
}

export function roamActiveFraction(length) {
  if (length <= 1) return 0
  return Math.min(0.85, 0.24 + (length - 2) * 0.065)
}

function cellKey(gx, gy) {
  return `${gx},${gy}`
}

function shuffleInPlace(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

// Place cheering spectators around the outside perimeter of the snake arena fence.
export function spectatorPositions(count, grid = SNAKE_GRID) {
  if (count <= 0) return []
  const halfW = (grid.cols * grid.cellSize) / 2
  const halfD = (grid.rows * grid.cellSize) / 2
  const spots = []
  let row = 0
  while (spots.length < count) {
    const margin = 1.9 + row * 1.95
    const xSpan = halfW + margin
    const zSpan = halfD + margin
    const step = 1.95
    const ring = []
    for (let x = -xSpan; x <= xSpan + 1e-6; x += step) ring.push({ x, z: -zSpan })
    for (let z = -zSpan + step; z <= zSpan + 1e-6; z += step) ring.push({ x: xSpan, z })
    for (let x = xSpan - step; x >= -xSpan - 1e-6; x -= step) ring.push({ x, z: zSpan })
    for (let z = zSpan - step; z > -zSpan + 1e-6; z -= step) ring.push({ x: -xSpan, z })

    const needed = count - spots.length
    if (needed >= ring.length) {
      for (const p of ring) spots.push({ x: p.x, z: p.z, yaw: Math.atan2(-p.x, -p.z) })
    } else {
      // Spread evenly around all four sides when this ring is only partially filled.
      for (let i = 0; i < needed; i++) {
        const p = ring[Math.floor((i * ring.length) / needed)]
        spots.push({ x: p.x, z: p.z, yaw: Math.atan2(-p.x, -p.z) })
      }
    }
    row++
  }
  return spots
}

export function createPlazaSnake({
  actorCount,
  headIndex = 0,
  initialDirection = 'right',
  grid = SNAKE_GRID,
  maxArenaActors = MAX_ARENA_ACTORS,
  random = Math.random
}) {
  const { cols, rows } = grid
  const startX = Math.floor(cols / 2)
  const startY = Math.floor(rows / 2)
  const safeHead = Math.max(0, Math.min(Math.max(0, actorCount - 1), headIndex))
  const startDir = DIRECTIONS[initialDirection] ? initialDirection : 'right'

  const candidateCells = []
  const fallbackCells = []
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      if (gx === startX && gy === startY) continue
      const distance = Math.abs(gx - startX) + Math.abs(gy - startY)
      if (distance >= 3) candidateCells.push({ gx, gy })
      else fallbackCells.push({ gx, gy })
    }
  }
  shuffleInPlace(candidateCells, random)
  shuffleInPlace(fallbackCells, random)
  const scatterPool = [...candidateCells, ...fallbackCells]

  const otherIndices = []
  for (let i = 0; i < actorCount; i++) {
    if (i !== safeHead) otherIndices.push(i)
  }
  shuffleInPlace(otherIndices, random)
  const maxFree = Math.max(0, Math.min(otherIndices.length, Math.min(maxArenaActors - 1, scatterPool.length)))
  const arenaOtherIndices = otherIndices.slice(0, maxFree)
  const spectatorIndices = otherIndices.slice(maxFree)
  const spectatorSpots = spectatorPositions(spectatorIndices.length, grid)

  const actors = new Array(actorCount)
  actors[safeHead] = {
    index: safeHead,
    role: 'head',
    gx: startX,
    gy: startY,
    prevGx: startX,
    prevGy: startY,
    yaw: DIRECTIONS[startDir].yaw,
    roamAge: 1
  }

  const dirs = Object.keys(DIRECTIONS)
  const freeIndices = []
  arenaOtherIndices.forEach((actorIndex, poolCursor) => {
    const cell = scatterPool[poolCursor]
    const dir = dirs[Math.floor(random() * dirs.length)]
    actors[actorIndex] = {
      index: actorIndex,
      role: 'free',
      gx: cell.gx,
      gy: cell.gy,
      prevGx: cell.gx,
      prevGy: cell.gy,
      yaw: DIRECTIONS[dir].yaw,
      roamAge: 1
    }
    freeIndices.push(actorIndex)
  })

  spectatorIndices.forEach((actorIndex, spotIndex) => {
    const spot = spectatorSpots[spotIndex]
    actors[actorIndex] = {
      index: actorIndex,
      role: 'spectator',
      gx: -1,
      gy: -1,
      prevGx: -1,
      prevGy: -1,
      wx: spot.x,
      wz: spot.z,
      yaw: spot.yaw,
      cheerPhase: spotIndex * 0.55,
      roamAge: 1
    }
  })

  const snake = [safeHead]
  let direction = startDir
  const inputQueue = []
  let status = 'playing'
  let endReason = null
  let elapsed = 0
  let stepAccumulator = 0
  let roamAccumulator = 0
  let caughtCount = 0
  let goal = null

  function spawnGoal() {
    const occupied = new Set()
    for (const idx of snake) occupied.add(cellKey(actors[idx].gx, actors[idx].gy))
    const head = actors[snake[0]]
    const farCells = []
    const nearCells = []
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        if (occupied.has(cellKey(gx, gy))) continue
        const dist = Math.abs(gx - head.gx) + Math.abs(gy - head.gy)
        if (dist >= 4) farCells.push({ gx, gy })
        else nearCells.push({ gx, gy })
      }
    }
    const pool = farCells.length ? farCells : nearCells
    if (!pool.length) return null
    goal = pool[Math.floor(random() * pool.length)]
    return goal
  }

  // If the arena starts with no free figures left to catch (e.g. solo 1-person plaza), spawn the Goal right away.
  if (freeIndices.length === 0) spawnGoal()

  function queueDirection(nextDir) {
    if (!DIRECTIONS[nextDir] || status !== 'playing') return false
    const reference = inputQueue.length ? inputQueue[inputQueue.length - 1] : direction
    if (nextDir === reference) return false
    if (snake.length > 1 && DIRECTIONS[reference].opposite === nextDir) return false
    if (inputQueue.length >= 2) inputQueue[1] = nextDir
    else inputQueue.push(nextDir)
    return true
  }

  function advancePlayer() {
    if (inputQueue.length) direction = inputQueue.shift()
    const vec = DIRECTIONS[direction]
    const head = actors[snake[0]]
    const nextX = head.gx + vec.dx
    const nextY = head.gy + vec.dy

    if (nextX < 0 || nextX >= cols || nextY < 0 || nextY >= rows) {
      status = 'gameover'
      endReason = 'wall'
      return { event: 'gameover', reason: 'wall' }
    }

    const freeMatchIdx = freeIndices.findIndex(idx => actors[idx].gx === nextX && actors[idx].gy === nextY)
    const caughtIndex = freeMatchIdx >= 0 ? freeIndices[freeMatchIdx] : -1

    const bodyCheckLimit = caughtIndex >= 0 ? snake.length : snake.length - 1
    for (let i = 0; i < bodyCheckLimit; i++) {
      const seg = actors[snake[i]]
      if (seg.gx === nextX && seg.gy === nextY) {
        status = 'gameover'
        endReason = 'self'
        return { event: 'gameover', reason: 'self' }
      }
    }

    const previousTail = actors[snake[snake.length - 1]]
    const tailPrevX = previousTail.gx
    const tailPrevY = previousTail.gy
    const prevCoords = snake.map(idx => ({ gx: actors[idx].gx, gy: actors[idx].gy }))

    head.prevGx = head.gx
    head.prevGy = head.gy
    head.gx = nextX
    head.gy = nextY
    head.yaw = vec.yaw

    for (let i = 1; i < snake.length; i++) {
      const seg = actors[snake[i]]
      const target = prevCoords[i - 1]
      seg.prevGx = seg.gx
      seg.prevGy = seg.gy
      seg.gx = target.gx
      seg.gy = target.gy
      const dx = seg.gx - seg.prevGx
      const dy = seg.gy - seg.prevGy
      if (dx !== 0 || dy !== 0) seg.yaw = Math.atan2(dx, dy)
    }

    if (caughtIndex >= 0) {
      freeIndices.splice(freeMatchIdx, 1)
      const joined = actors[caughtIndex]
      joined.role = 'body'
      joined.prevGx = joined.gx
      joined.prevGy = joined.gy
      joined.gx = tailPrevX
      joined.gy = tailPrevY
      const lead = actors[snake[snake.length - 1]]
      joined.yaw = Math.atan2(lead.gx - joined.gx, lead.gy - joined.gy)
      snake.push(caughtIndex)
      caughtCount++
      if (freeIndices.length === 0 && !goal) {
        const spawned = spawnGoal()
        return { event: 'caught', actorIndex: caughtIndex, length: snake.length, goal: spawned }
      }
      return { event: 'caught', actorIndex: caughtIndex, length: snake.length }
    }

    if (goal && nextX === goal.gx && nextY === goal.gy) {
      status = 'victory'
      endReason = 'goal'
      return { event: 'victory', reason: 'goal', length: snake.length }
    }

    return { event: 'moved' }
  }

  function advanceRoaming() {
    if (!freeIndices.length) return
    const fraction = roamActiveFraction(snake.length)
    if (fraction <= 0) return

    const occupied = new Set()
    for (const idx of snake) occupied.add(cellKey(actors[idx].gx, actors[idx].gy))
    for (const idx of freeIndices) occupied.add(cellKey(actors[idx].gx, actors[idx].gy))

    const head = actors[snake[0]]
    const headVec = DIRECTIONS[direction]
    const frontKey = cellKey(head.gx + headVec.dx, head.gy + headVec.dy)

    const order = shuffleInPlace([...freeIndices], random)
    const movers = Math.max(1, Math.round(order.length * fraction))
    const dirList = Object.values(DIRECTIONS)

    for (let i = 0; i < movers; i++) {
      const actor = actors[order[i]]
      actor.prevGx = actor.gx
      actor.prevGy = actor.gy
      actor.roamAge = 0
      const options = []
      for (const vec of dirList) {
        const nx = actor.gx + vec.dx
        const ny = actor.gy + vec.dy
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue
        const key = cellKey(nx, ny)
        if (occupied.has(key) || key === frontKey) continue
        options.push({ nx, ny, yaw: vec.yaw, key })
      }
      if (!options.length) {
        actor.roamAge = 1
        continue
      }
      const chosen = options[Math.floor(random() * options.length)]
      occupied.delete(cellKey(actor.gx, actor.gy))
      occupied.add(chosen.key)
      actor.gx = chosen.nx
      actor.gy = chosen.ny
      actor.yaw = chosen.yaw
    }
  }

  function update(dt) {
    if (status !== 'playing' || dt <= 0) return []
    const clampedDt = Math.min(dt, 0.1)
    elapsed += clampedDt
    stepAccumulator += clampedDt
    const events = []

    let stepInterval = playerStepInterval(snake.length)
    while (stepAccumulator >= stepInterval && status === 'playing') {
      stepAccumulator -= stepInterval
      const outcome = advancePlayer()
      if (outcome.event !== 'moved') events.push(outcome)
      stepInterval = playerStepInterval(snake.length)
    }

    if (status === 'playing') {
      const rInterval = roamStepInterval(snake.length)
      if (Number.isFinite(rInterval)) {
        roamAccumulator += clampedDt
        if (roamAccumulator >= rInterval) {
          roamAccumulator %= rInterval
          advanceRoaming()
        }
        for (const idx of freeIndices) {
          const actor = actors[idx]
          if (actor.roamAge < 1) {
            actor.roamAge = Math.min(1, actor.roamAge + clampedDt / Math.min(rInterval, 0.35))
          }
        }
      }
    }

    return events
  }

  function getSnapshot() {
    const stepInterval = playerStepInterval(snake.length)
    const moveProgress = status === 'playing' ? Math.min(1, stepAccumulator / stepInterval) : 1
    return {
      status,
      endReason,
      elapsed,
      length: snake.length,
      caughtCount,
      remainingFree: freeIndices.length,
      spectatorCount: spectatorIndices.length,
      goal: goal ? { ...goal } : null,
      direction,
      moveProgress,
      roamInterval: roamStepInterval(snake.length),
      playerInterval: stepInterval,
      snake: [...snake],
      actors
    }
  }

  return {
    grid,
    queueDirection,
    update,
    getSnapshot
  }
}
