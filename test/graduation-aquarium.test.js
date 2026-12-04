import assert from 'node:assert/strict'
import test from 'node:test'
import {
  AQUARIUM_TIERS,
  MAX_BANANA_HEIGHT,
  boatDraftOffset,
  canReachDepth,
  clampSwimmerY,
  computeDeckSlots,
  growFromBanana,
  resolveAquariumMetrics,
  tierForCount
} from '../src/graduation-aquarium/metrics.js'
import { aquariumMessages } from '../src/graduation-aquarium/messages.js'

test('tier thresholds map commit counts to L0–L4 accurately', () => {
  assert.equal(tierForCount(0).id, 0)
  assert.equal(tierForCount(1).id, 0)
  assert.equal(tierForCount(2).id, 1)
  assert.equal(tierForCount(4).id, 1)
  assert.equal(tierForCount(5).id, 2)
  assert.equal(tierForCount(11).id, 2)
  assert.equal(tierForCount(12).id, 3)
  assert.equal(tierForCount(29).id, 3)
  assert.equal(tierForCount(30).id, 4)
  assert.equal(tierForCount(113).id, 4)
})

test('speed bands are strictly disjoint across all tiers even under large crowds', () => {
  const maxByTier = new Array(AQUARIUM_TIERS.length).fill(-Infinity)
  const minByTier = new Array(AQUARIUM_TIERS.length).fill(Infinity)
  const samples = [1, 2, 3, 4, 5, 8, 11, 12, 20, 29, 30, 69, 113]

  for (let i = 0; i < 300; i++) {
    const count = samples[i % samples.length]
    const metrics = resolveAquariumMetrics({ login: `dev-${i}`, count }, 300, i)
    maxByTier[metrics.tier] = Math.max(maxByTier[metrics.tier], metrics.speed)
    minByTier[metrics.tier] = Math.min(minByTier[metrics.tier], metrics.speed)
  }

  for (let t = 0; t < AQUARIUM_TIERS.length - 1; t++) {
    assert.ok(maxByTier[t] < minByTier[t + 1], `tier ${t} max (${maxByTier[t]}) must stay strictly below tier ${t + 1} min (${minByTier[t + 1]})`)
  }
})

test('vertical roaming strictly isolates L0 swim-ring from L1–L4 divers and enforces earned floor', () => {
  const surfaceMax = AQUARIUM_TIERS[0].roamY[1]
  const diveMin = AQUARIUM_TIERS[1].roamY[0]
  assert.ok(surfaceMax < diveMin, 'L0 surface zone must have a clean gap above L1–L4 diving zones')

  assert.equal(clampSwimmerY(0, 600), surfaceMax)
  assert.equal(clampSwimmerY(1, 100), diveMin)
  assert.equal(clampSwimmerY(1, 600), AQUARIUM_TIERS[1].roamY[1])
  assert.equal(clampSwimmerY(2, 100), diveMin)
  assert.equal(clampSwimmerY(2, 600), AQUARIUM_TIERS[2].roamY[1])
  assert.equal(clampSwimmerY(4, 100), diveMin)
  assert.equal(clampSwimmerY(4, 700), AQUARIUM_TIERS[4].roamY[1])
})

test('reserved frequency and maxCommitSize fields adjust metrics within tier bounds', () => {
  const slow = resolveAquariumMetrics({ login: 'alice', count: 15, frequency: 0, maxCommitSize: 10 }, 50, 0)
  const fast = resolveAquariumMetrics({ login: 'alice', count: 15, frequency: 1, maxCommitSize: 5000 }, 50, 0)
  assert.equal(slow.tier, 3)
  assert.equal(fast.tier, 3)
  assert.equal(slow.speed, AQUARIUM_TIERS[3].speed[0])
  assert.equal(fast.speed, AQUARIUM_TIERS[3].speed[1])
  assert.ok(fast.baseHeight > slow.baseHeight)
})

test('computeDeckSlots keeps constant figure size on open deck clear of cabin and shelters overflow in cabin', () => {
  const empty = computeDeckSlots(0)
  assert.equal(empty.slots.length, 0)

  const deckY = 186
  const minTopY = 16
  let baselineHeight = null
  for (const total of [1, 5, 12, 25, 126, 350]) {
    const { slots, figureHeight, cabinCount } = computeDeckSlots(total, 48, deckY, minTopY)
    assert.equal(slots.length, total)
    if (baselineHeight === null) baselineHeight = figureHeight
    assert.equal(figureHeight, baselineHeight, `figureHeight must not shrink for count=${total}`)
    assert.equal(cabinCount, Math.max(0, total - 12))
    for (const slot of slots) {
      if (slot.inCabin) continue
      const topY = deckY + slot.dy - slot.h
      assert.ok(topY >= minTopY - 0.01, `slot top (${topY}) clipped above ${minTopY} for count=${total}`)
      assert.ok(slot.dx >= -6, `deck slot dx (${slot.dx}) must stay clear of the left stern cabin`)
    }
  }
  assert.ok(boatDraftOffset(50) > boatDraftOffset(1))
})

test('aquarium messages provide complete trilingual copy', () => {
  for (const lang of ['en', 'zh-CN', 'ja']) {
    const copy = aquariumMessages[lang]
    assert.ok(copy.tab && copy.canvas && copy.hint)
  }
})

test('createAquarium handles passive highlight, interactive net capture, castle click, and in-place atlas swap', async t => {
  const { createAquarium } = await import('../src/graduation-aquarium/index.js')
  const makeCtx = () => new Proxy({}, {
    get(_, prop) {
      if (prop === 'measureText') return text => ({ width: String(text).length * 8 })
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(144 * 168 * 4).fill(255) })
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} })
      return () => {}
    }
  })
  const makeCanvas = () => Object.assign(new EventTarget(), {
    width: 1200,
    height: 700,
    style: { cursor: '', removeProperty() { this.cursor = '' } },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 700 }),
    getContext: () => makeCtx()
  })

  const canvas = makeCanvas()
  const host = { innerHTML: '', querySelector: () => canvas }
  const doc = Object.assign(new EventTarget(), {
    hidden: false,
    createElement: () => makeCanvas()
  })
  const win = {
    matchMedia: () => Object.assign(new EventTarget(), { matches: true })
  }
  for (const [key, value] of Object.entries({
    document: doc,
    window: win,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {}
  })) {
    const prev = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => prev ? Object.defineProperty(globalThis, key, prev) : delete globalThis[key])
  }

  let houseClicks = 0
  const memberClicks = []
  const aquarium = createAquarium(host, {
    language: 'zh-CN',
    onMember: idx => memberClicks.push(idx),
    onHouse: () => { houseClicks++ }
  })

  const sheetA = { width: 144 * 8, height: 168 * 6 }
  const sheetB = { width: 144 * 8, height: 168 * 6 }
  const snapshot = {
    tag: 'v1.0.0',
    contributors: [
      { login: 'alice', count: 40, githubId: '1' },
      { login: 'bob', count: 1, githubId: '2' }
    ]
  }
  const atlasA = { spriteFor: () => ({ sheet: sheetA, tile: 0 }) }
  const atlasB = { spriteFor: () => ({ sheet: sheetB, tile: 1 }) }

  aquarium.show({ snapshot, atlas: atlasA, logo: null })
  aquarium.setActive(true)
  aquarium.select(0, false)
  aquarium.select(1, true)
  // Same snapshot with updated claims swaps atlas in-place without crashing or resetting.
  aquarium.show({ snapshot, atlas: atlasB, logo: null })

  // Clicking the castle bounds triggers onHouse
  canvas.dispatchEvent(Object.assign(new Event('click'), { clientX: 900, clientY: 560 }))
  assert.equal(houseClicks, 1)

  aquarium.dispose()
  assert.equal(host.innerHTML, '')
})

test('articulated makeFigure exposes limb rig and poseSwimmerRig animates swim & float postures', async () => {
  const { makeFigure, initial } = await import('../src/figurine.js')
  const { poseSwimmerRig } = await import('../src/graduation-aquarium/swimmers.js')

  const plain = makeFigure(initial, { primitiveOnly: true })
  assert.equal(plain.userData.rig, undefined)

  const rigged = makeFigure(initial, { primitiveOnly: true, articulated: true })
  assert.ok(rigged.userData.rig)
  for (const limb of ['head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']) {
    assert.ok(rigged.userData.rig[limb].children.length > 0, `expected meshes in ${limb}`)
  }

  poseSwimmerRig(rigged, 'swim', 0)
  const armA = rigged.userData.rig.leftArm.rotation.x
  poseSwimmerRig(rigged, 'swim', Math.PI / 2)
  const armB = rigged.userData.rig.leftArm.rotation.x
  assert.notEqual(armA, armB)
  assert.ok(rigged.rotation.x > 1.0, 'swim pose pitches figure horizontally')

  poseSwimmerRig(rigged, 'float', Math.PI / 4)
  assert.ok(rigged.rotation.x < 0.2, 'float pose stays upright inside swim ring')
})

test('banana reachability respects strict tier depth isolation and caps growth at half boat size', () => {
  // Surface banana (L0): only L0 can eat it, underwater divers cannot enter L0
  assert.equal(canReachDepth(0, 220), true)
  assert.equal(canReachDepth(1, 220), false)
  assert.equal(canReachDepth(4, 220), false)

  // Deep floor banana (L4): only L4 can reach it
  assert.equal(canReachDepth(0, 580), false)
  assert.equal(canReachDepth(1, 580), false)
  assert.equal(canReachDepth(2, 580), false)
  assert.equal(canReachDepth(3, 580), false)
  assert.equal(canReachDepth(4, 580), true)

  // Snorkel banana (L1): all underwater divers L1–L4 can reach it, L0 cannot
  assert.equal(canReachDepth(0, 300), false)
  assert.equal(canReachDepth(1, 300), true)
  assert.equal(canReachDepth(4, 300), true)

  // Eating grows the swimmer and caps cleanly at MAX_BANANA_HEIGHT
  let h = 50
  for (let i = 0; i < 10; i++) h = growFromBanana(h)
  assert.equal(h, MAX_BANANA_HEIGHT)
})

test('partitionSwimmerVariants splits L0 into float sheets and L1+ into dive gear classes', async () => {
  const { partitionSwimmerVariants, GEAR_SNORKEL } =
    await import('../src/graduation-aquarium/swimmers.js')
  const contributors = [
    { login: 'surf1', count: 1 },
    { login: 'surf2', count: 1 },
    { login: 'diver1', count: 3 },
    { login: 'diver2', count: 40 },
    { login: 'diver3', count: 8 }
  ]
  const res = partitionSwimmerVariants(contributors, null)
  assert.ok(res.floatVariants.length >= 1)
  assert.ok(res.swimVariants.length >= 1)
  assert.equal(res.memberSwimIndex[0], -1)
  assert.equal(res.memberSwimIndex[1], -1)
  assert.ok(res.memberFloatIndex[0] >= 0)
  assert.equal(res.memberFloatIndex[2], -1)
  assert.equal(res.memberFloatIndex[3], -1)
  assert.ok(res.memberSwimIndex[2] >= 0)
  assert.ok(res.memberSwimIndex[3] >= 0)

  const gearOf = i => res.swimVariants[res.memberSwimIndex[i]].gear
  assert.equal(gearOf(2), GEAR_SNORKEL, 'L1 keeps the surface tube')
  assert.equal(gearOf(4), gearOf(3), 'depth alone no longer changes the rig')
  assert.notEqual(gearOf(2), gearOf(3), 'snorkel and tank stay distinct')
})

// The helmet is capped by rank, not by a commit threshold, so its atlas cost cannot grow
// with the release: at most HELMET_RANKS extra rows however many contributors ship.
test('only the top-ranked divers wear the helmet, and the cut holds past the limit', async () => {
  const { partitionSwimmerVariants, topRankedIndexes, GEAR_HELMET, GEAR_SCUBA, GEAR_SNORKEL, HELMET_RANKS } =
    await import('../src/graduation-aquarium/swimmers.js')
  const contributors = Array.from({ length: 14 }, (_, i) => ({ login: `dev-${i}`, count: 100 - i * 5 }))
  contributors.push({ login: 'rookie', count: 3 })

  const top = topRankedIndexes(contributors)
  assert.equal(top.size, HELMET_RANKS)
  assert.ok(top.has(0) && top.has(HELMET_RANKS - 1))
  assert.ok(!top.has(HELMET_RANKS))

  const res = partitionSwimmerVariants(contributors, null)
  const gearOf = i => res.swimVariants[res.memberSwimIndex[i]].gear
  for (let i = 0; i < HELMET_RANKS; i++) assert.equal(gearOf(i), GEAR_HELMET, `rank ${i + 1} wears the helmet`)
  for (let i = HELMET_RANKS; i < 14; i++) assert.equal(gearOf(i), GEAR_SCUBA, `rank ${i + 1} stays on scuba`)
  // A top-ten finisher who only reached L1 still snorkels: the helmet rides on scuba.
  assert.equal(gearOf(14), GEAR_SNORKEL)
})

// The atlas has to grow with the number of distinct looks, not with the crowd: one outfit
// seen at two depths used to cost two baked rows, which is what blew up texture memory.
test('one claimed look swimming at two depths costs a single baked row', async () => {
  const { partitionSwimmerVariants } = await import('../src/graduation-aquarium/swimmers.js')
  const { indexClaims } = await import('../src/public-claims.js')
  const figure = { hair: 2, dye: 3, skin: 1, outfit: 5, shoes: 1, body: 2 }
  // Ten higher-ranked contributors first, so the pair under test is on the ordinary rig.
  const contributors = [
    ...Array.from({ length: 10 }, (_, i) => ({ login: `lead-${i}`, count: 500 - i })),
    { login: 'mid', count: 8 },
    { login: 'deep', count: 90 }
  ]
  const claims = indexClaims([
    { login: 'mid', figure },
    { login: 'deep', figure }
  ])
  const res = partitionSwimmerVariants(contributors, claims)
  assert.equal(res.memberSwimIndex[10], res.memberSwimIndex[11])
})

test('buildBarracks batches static geometry by material into ~12 draw calls while keeping animated flag', async t => {
  const makeCtx = () => new Proxy({}, {
    get(_, prop) {
      if (prop === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
      if (prop === 'createLinearGradient') return () => ({ addColorStop() {} })
      return () => {}
    }
  })
  const prevDoc = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ width: 0, height: 0, getContext: makeCtx }) }
  })
  t.after(() => prevDoc ? Object.defineProperty(globalThis, 'document', prevDoc) : delete globalThis.document)

  const { buildBarracks, buildPineapple, buildReefStones } = await import('../src/graduation-aquarium/props.js')
  const { group, flag } = buildBarracks()
  assert.ok(group.children.includes(flag), 'animated banner must remain a distinct mesh')
  assert.ok(group.children.length <= 15, `expected batched meshes <= 15, got ${group.children.length}`)
  assert.ok(group.children.every(m => m.userData.interactive === 'barracks'))

  const stones = buildReefStones()
  assert.ok(stones.children.length > 0 && stones.children.length <= 10, `expected batched reef stones <= 10, got ${stones.children.length}`)

  // The pineapple is a separate prop on purpose, and it is placed well clear of the stones
  // so the seafloor never lines the two up as one borrowed tableau.
  const pineapple = buildPineapple()
  assert.ok(pineapple.children.length > 0 && pineapple.children.length <= 4, `expected batched pineapple <= 4, got ${pineapple.children.length}`)
  assert.ok(pineapple.position.distanceTo(stones.position) > 6, 'pineapple must stay far from the reef stones')
})
