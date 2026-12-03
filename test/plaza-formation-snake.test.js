import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BOLD_WORD_THRESHOLD,
  buildFormationSlots,
  FORMATION_LETTERS,
  formationTier,
  FULL_WORD_THRESHOLD,
  letterWallCapacity,
  pickFormationLetter,
  resolveFormationLabel
} from '../src/plaza-formation.js'
import {
  createPlazaSnake,
  MAX_ARENA_ACTORS,
  playerStepInterval,
  roamActiveFraction,
  roamStepInterval,
  SNAKE_GRID
} from '../src/plaza-snake.js'

function advance(game, seconds, step = 0.05) {
  const events = []
  let remaining = seconds
  while (remaining > 1e-6) {
    const dt = Math.min(step, remaining)
    events.push(...game.update(dt))
    remaining -= dt
  }
  return events
}

test('pickFormationLetter always picks one of D, I, F, Y', () => {
  const picked = new Set([0, 0.25, 0.5, 0.75, 0.999].map(v => pickFormationLetter(() => v)))
  assert.deepEqual([...picked].sort(), [...FORMATION_LETTERS].sort())
})

test('italic human-wall letter fills from top-left and keeps stacking thicker with more contributors', () => {
  for (const letter of FORMATION_LETTERS) {
    const cap = letterWallCapacity(letter)
    const count = FULL_WORD_THRESHOLD - 1
    const slots = buildFormationSlots(letter, count)
    assert.equal(slots.length, count)
    assert.equal(resolveFormationLabel(letter, count), letter)

    // Base layer fills strictly top-left to bottom-right.
    const base = slots.slice(0, cap.base)
    assert.ok(base.every(slot => slot.zone === 'letter-base' && slot.layer === 0))
    for (let i = 1; i < base.length; i++) {
      const prev = base[i - 1]
      const curr = base[i]
      assert.ok(curr.row > prev.row || (curr.row === prev.row && curr.col > prev.col))
    }

    // Top row is sheared right relative to bottom row for retro italic slant.
    const sameColTop = base.find(slot => slot.row === 0)
    const sameColBottom = base.find(slot => slot.row === 4 && slot.col === sameColTop.col)
    if (sameColTop && sameColBottom) {
      assert.ok(sameColTop.x > sameColBottom.x)
      assert.ok(sameColTop.z < sameColBottom.z)
    }

    // Overflow stacks onto layer 1, layer 2, ... directly on the letter with no outer ring.
    const upper = slots.slice(cap.base)
    assert.ok(upper.length > 0)
    assert.ok(upper.every(slot => slot.zone === 'letter-stack' && slot.layer >= 1 && slot.y > 2))
    assert.ok(slots.some(slot => slot.layer >= 2))
  }
})

test('progressive DIFY tiers transition cleanly from single letter to bleachers (38..86) to bold choreography (87..126)', () => {
  assert.equal(FULL_WORD_THRESHOLD, 38)
  assert.equal(BOLD_WORD_THRESHOLD, 87)
  assert.equal(formationTier(16), 'single')
  assert.equal(formationTier(50), 'bleachers')
  assert.equal(formationTier(100), 'choreography')
  assert.equal(resolveFormationLabel('D', 50), 'DIFY')
  assert.equal(resolveFormationLabel('D', 100), 'DIFY')

  // Tier 2 (50 contributors): 5-tier stadium bleachers where upper rows stand strictly higher than lower rows.
  const bleacherSlots = buildFormationSlots('D', 50)
  assert.equal(bleacherSlots.length, 50)
  assert.ok(bleacherSlots.every(slot => slot.tier === 'bleachers' && slot.fullWord === true))
  const row0 = bleacherSlots.find(s => s.layer === 0 && s.row === 0)
  const row4 = bleacherSlots.find(s => s.layer === 0 && s.row === 4)
  assert.ok(row0.y > row4.y + 8, 'top bleacher row should rise cleanly above ground row')
  assert.equal(bleacherSlots.filter(s => s.hasPad).length, 38)

  // Tier 3 (100 and 126 contributors): 7-row bold choreography DIFY with 87 base floor pads.
  const choreo100 = buildFormationSlots('D', 100)
  assert.equal(choreo100.length, 100)
  assert.ok(choreo100.every(slot => slot.tier === 'choreography' && slot.fullWord === true))
  assert.equal(choreo100.filter(s => s.hasPad).length, 87)
  assert.equal(choreo100.filter(s => s.layer === 0).length, 87)
  assert.equal(choreo100.filter(s => s.layer === 1).length, 13)

  const choreo126 = buildFormationSlots('D', 126)
  assert.equal(choreo126.length, 126)
  assert.equal(choreo126.filter(s => s.layer === 0).length, 87)
  assert.equal(choreo126.filter(s => s.layer === 1).length, 39)
})

test('snake caps active arena figures and seats overflow outside the fence as cheering spectators', () => {
  const game = createPlazaSnake({
    actorCount: 126,
    headIndex: 10,
    initialDirection: 'right',
    grid: SNAKE_GRID,
    random: () => 0.37
  })
  const snap = game.getSnapshot()
  const heads = snap.actors.filter(a => a.role === 'head')
  const free = snap.actors.filter(a => a.role === 'free')
  const spectators = snap.actors.filter(a => a.role === 'spectator')

  assert.equal(heads.length, 1)
  assert.equal(heads[0].index, 10)
  assert.equal(free.length, MAX_ARENA_ACTORS - 1)
  assert.equal(spectators.length, 126 - MAX_ARENA_ACTORS)
  assert.equal(snap.spectatorCount, 126 - MAX_ARENA_ACTORS)

  // Every spectator stands strictly outside the glowing arena fence.
  const halfW = (SNAKE_GRID.cols * SNAKE_GRID.cellSize) / 2
  const halfD = (SNAKE_GRID.rows * SNAKE_GRID.cellSize) / 2
  for (const spec of spectators) {
    assert.ok(Math.abs(spec.wx) > halfW || Math.abs(spec.wz) > halfD)
  }
})

test('16 contributors complete every letter base and start stacking the second wall layer', () => {
  const sampleCount = 16
  for (const letter of FORMATION_LETTERS) {
    const cap = letterWallCapacity(letter)
    assert.ok(cap.base < sampleCount, `${letter} base (${cap.base}) should complete within ${sampleCount} contributors`)
    const slots = buildFormationSlots(letter, sampleCount)
    assert.equal(slots.length, sampleCount)
    assert.ok(slots.some(slot => slot.layer === 1))
  }
})

test('snake scatters non-head figures, grows when catching them, and ends on wall collision', () => {
  const grid = { cols: 9, rows: 7, cellSize: 1.5 }
  const game = createPlazaSnake({
    actorCount: 16,
    headIndex: 3,
    initialDirection: 'right',
    grid,
    random: () => 0.42
  })

  const start = game.getSnapshot()
  assert.equal(start.status, 'playing')
  assert.deepEqual(start.snake, [3])

  // Verify unique coordinates and initial safety buffer around head.
  const coords = new Set()
  const head = start.actors[3]
  for (const actor of start.actors) {
    const key = `${actor.gx},${actor.gy}`
    assert.ok(!coords.has(key), `duplicate cell ${key}`)
    coords.add(key)
    if (actor.index !== 3) {
      assert.equal(actor.role, 'free')
      assert.ok(Math.abs(actor.gx - head.gx) + Math.abs(actor.gy - head.gy) >= 3)
    }
  }

  // Place a free actor directly in front of the head and verify catching grows the train.
  const target = start.actors.find(a => a.role === 'free')
  target.gx = head.gx + 1
  target.gy = head.gy
  const events = advance(game, 0.25)
  assert.ok(events.some(ev => ev.event === 'caught' && ev.actorIndex === target.index))
  assert.equal(game.getSnapshot().length, 2)
  assert.equal(game.getSnapshot().snake[0], 3)
  assert.equal(game.getSnapshot().snake[1], target.index)

  // Keep moving right until hitting the right wall.
  let overEvent = null
  for (let step = 0; step < 30 && !overEvent; step++) {
    const batch = advance(game, 0.1)
    overEvent = batch.find(ev => ev.event === 'gameover') || null
  }
  assert.ok(overEvent)
  assert.equal(overEvent.reason, 'wall')
  const ended = game.getSnapshot()
  assert.equal(ended.status, 'gameover')
  assert.equal(ended.endReason, 'wall')
  assert.ok(ended.elapsed > 0)
})

test('snake ends when colliding with its own train body', () => {
  const grid = { cols: 11, rows: 11, cellSize: 1.5 }
  const game = createPlazaSnake({
    actorCount: 12,
    headIndex: 0,
    initialDirection: 'right',
    grid,
    random: () => 0.1
  })

  // Force-feed 4 actors directly ahead so the train reaches length 5.
  for (let i = 1; i <= 4; i++) {
    const snap = game.getSnapshot()
    const head = snap.actors[0]
    const free = snap.actors.find(a => a.role === 'free')
    free.gx = head.gx + 1
    free.gy = head.gy
    advance(game, 0.23)
  }
  assert.equal(game.getSnapshot().length, 5)

  // Turn down, left, then up into our own body.
  game.queueDirection('down')
  advance(game, 0.23)
  game.queueDirection('left')
  advance(game, 0.23)
  game.queueDirection('up')
  const events = advance(game, 0.23)
  assert.ok(events.some(ev => ev.event === 'gameover' && ev.reason === 'self'))
  assert.equal(game.getSnapshot().endReason, 'self')
})

test('free figures begin wandering randomly slower than the player as the train grows', () => {
  assert.equal(roamStepInterval(1), Infinity)
  assert.equal(roamActiveFraction(1), 0)

  for (const len of [2, 5, 10, 20, 40]) {
    const player = playerStepInterval(len)
    const roam = roamStepInterval(len)
    assert.ok(Number.isFinite(roam))
    assert.ok(roam > player, `expected roam (${roam}) to stay slower than player (${player}) at length ${len}`)
  }
  assert.ok(roamStepInterval(15) < roamStepInterval(2))
  assert.ok(roamActiveFraction(15) > roamActiveFraction(2))

  // Simulate roaming after growing to length 6 and verify free actors actually move safely.
  const grid = { cols: 15, rows: 13, cellSize: 1.5 }
  let seed = 7
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  const game = createPlazaSnake({ actorCount: 24, headIndex: 0, initialDirection: 'right', grid, random: rand })
  for (let i = 0; i < 5; i++) {
    const snap = game.getSnapshot()
    const head = snap.actors[0]
    const free = snap.actors.find(a => a.role === 'free')
    free.gx = head.gx + 1
    free.gy = head.gy
    advance(game, 0.23)
  }
  // Turn down so we don't hit the right wall while observing roaming.
  game.queueDirection('down')
  const before = new Map(game.getSnapshot().actors.filter(a => a.role === 'free').map(a => [a.index, `${a.gx},${a.gy}`]))
  advance(game, 0.8)
  const after = game.getSnapshot().actors.filter(a => a.role === 'free')
  const movedCount = after.filter(a => before.get(a.index) !== `${a.gx},${a.gy}`).length
  assert.ok(movedCount > 0, 'expected some scattered figures to wander randomly as the train grew')

  // No overlaps or out-of-bounds after roaming.
  const occupied = new Set()
  for (const a of game.getSnapshot().actors) {
    assert.ok(a.gx >= 0 && a.gx < grid.cols && a.gy >= 0 && a.gy < grid.rows)
    const key = `${a.gx},${a.gy}`
    assert.ok(!occupied.has(key), `overlap at ${key}`)
    occupied.add(key)
  }
})

test('catching the last free figure spawns a random GOAL portal and entering it triggers victory', () => {
  const grid = { cols: 11, rows: 9, cellSize: 1.5 }
  const game = createPlazaSnake({
    actorCount: 2,
    headIndex: 0,
    initialDirection: 'right',
    grid,
    random: () => 0.5
  })

  // Before catching the last free figure, no goal exists yet.
  assert.equal(game.getSnapshot().goal, null)

  // Place the only free figure right in front of the head and catch it.
  const snap0 = game.getSnapshot()
  const head = snap0.actors[0]
  const lastFree = snap0.actors[1]
  lastFree.gx = head.gx + 1
  lastFree.gy = head.gy

  const catchEvents = advance(game, 0.25)
  assert.ok(catchEvents.some(ev => ev.event === 'caught' && ev.goal))
  const afterCatch = game.getSnapshot()
  assert.equal(afterCatch.remainingFree, 0)
  assert.ok(afterCatch.goal)
  assert.ok(afterCatch.goal.gx >= 0 && afterCatch.goal.gx < grid.cols)
  assert.ok(afterCatch.goal.gy >= 0 && afterCatch.goal.gy < grid.rows)

  // Steer the train step-by-step into the spawned goal cell and verify victory.
  const goal = afterCatch.goal
  let victoryEvent = null
  for (let i = 0; i < 40 && !victoryEvent; i++) {
    const cur = game.getSnapshot()
    const h = cur.actors[0]
    let desired = null
    if (h.gx < goal.gx) desired = 'right'
    else if (h.gx > goal.gx) desired = 'left'
    else if (h.gy < goal.gy) desired = 'down'
    else if (h.gy > goal.gy) desired = 'up'
    // If the goal is directly behind a 2+ length train, sidestep vertically first rather than 180-reversing.
    if (desired && desired !== cur.direction && !game.queueDirection(desired)) {
      game.queueDirection(h.gy > 0 ? 'up' : 'down')
    }
    const events = advance(game, 0.24)
    victoryEvent = events.find(ev => ev.event === 'victory') || null
  }
  assert.ok(victoryEvent, 'expected reaching the goal to trigger victory')
  assert.equal(game.getSnapshot().status, 'victory')
  assert.equal(game.getSnapshot().endReason, 'goal')

  // Solo 1-person plaza spawns a goal immediately so solo players can also reach GOAL.
  const solo = createPlazaSnake({ actorCount: 1, headIndex: 0, grid, random: () => 0.3 })
  assert.ok(solo.getSnapshot().goal)
})

test('very small crowds (< 7) avoid sparse Y split and stay compact together', () => {
  assert.equal(resolveFormationLabel('Y', 3), 'D')
  const tiny = buildFormationSlots('Y', 3)
  assert.equal(tiny.length, 3)
  // All 3 figures stand side-by-side on row 0 without a wide gap.
  assert.ok(tiny.every(slot => slot.row === 0))
  assert.equal(tiny[1].col - tiny[0].col, 1)
  assert.equal(tiny[2].col - tiny[1].col, 1)

  // Once 7+ contributors are present, Y forms a complete connected letter and is allowed.
  assert.equal(resolveFormationLabel('Y', 7), 'Y')
})
