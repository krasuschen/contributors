export const AQUARIUM_WIDTH = 1200
export const AQUARIUM_HEIGHT = 700
export const WATERLINE_Y = 212
export const TANK_LEFT = 64
export const TANK_RIGHT = 1136
export const TANK_BOTTOM = 656
// Screen-space fallback used only when WebGL is unavailable and no raycaster exists.
export const BARRACKS_BOUNDS = { x: 848, y: 506, w: 158, h: 136 }

// Calibrated from real Dify releases (top contributors reach 30–110+ commits).
export const AQUARIUM_TIERS = [
  { id: 0, key: 'surface', minCount: 0, spawnY: [208, 228], roamY: [208, 232], speed: [12, 22], tintAlpha: 0 },
  { id: 1, key: 'snorkel', minCount: 2, spawnY: [272, 340], roamY: [265, 345], speed: [28, 42], tintAlpha: 0.05 },
  { id: 2, key: 'mid', minCount: 5, spawnY: [350, 432], roamY: [265, 438], speed: [50, 68], tintAlpha: 0.1 },
  { id: 3, key: 'deep', minCount: 12, spawnY: [442, 528], roamY: [265, 534], speed: [78, 100], tintAlpha: 0.15 },
  { id: 4, key: 'floor', minCount: 30, spawnY: [530, 606], roamY: [265, 612], speed: [112, 142], tintAlpha: 0.2 }
]

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

export function hashFraction(seed) {
  let h = 2166136261 >>> 0
  const text = String(seed ?? '')
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

export function tierForCount(count) {
  const safe = Math.max(0, Number(count) || 0)
  for (let i = AQUARIUM_TIERS.length - 1; i >= 0; i--) {
    if (safe >= AQUARIUM_TIERS[i].minCount) return AQUARIUM_TIERS[i]
  }
  return AQUARIUM_TIERS[0]
}

// Keep contributor size consistent across small and large releases; size differences
// should read primarily as contribution level rather than shrinking big crowds to ants.
function crowdBaseHeight(totalContributors) {
  const n = Math.max(1, Number(totalContributors) || 1)
  return clamp(Math.sqrt(160000 / n), 40, 56)
}

// Adapter reserves optional frequency (0..1) and maxCommitSize (>0) for future snapshots.
export function resolveAquariumMetrics(contributor, totalContributors, index = 0) {
  const count = Math.max(1, Number(contributor?.count) || 1)
  const tier = tierForCount(count)
  const [minSpeed, maxSpeed] = tier.speed
  const jitter = hashFraction(`${contributor?.login ?? index}:speed`)

  const nextTier = AQUARIUM_TIERS[tier.id + 1]
  const countProgress = nextTier
    ? clamp((count - tier.minCount) / Math.max(1, nextTier.minCount - tier.minCount), 0, 1)
    : clamp(Math.log2(1 + (count - tier.minCount) / 20) / 2.5, 0, 1)

  const speedFactor = Number.isFinite(contributor?.frequency)
    ? clamp(contributor.frequency, 0, 1)
    : clamp(countProgress * 0.55 + jitter * 0.45, 0, 1)

  const speed = clamp(minSpeed + (maxSpeed - minSpeed) * speedFactor, minSpeed, maxSpeed)

  const sizeBase = crowdBaseHeight(totalContributors)
  const countScale = 1 + clamp(Math.log2(count) / 7, 0, 1) * 0.42
  const commitBonus = Number.isFinite(contributor?.maxCommitSize) && contributor.maxCommitSize > 0
    ? clamp(Math.log10(1 + contributor.maxCommitSize) / 16, 0, 0.25)
    : 0
  const sizeMultiplier = clamp(countScale + commitBonus, 1, 1.55)

  return {
    tier: tier.id,
    speed,
    baseHeight: sizeBase * sizeMultiplier,
    spawnY: tier.spawnY,
    roamY: tier.roamY,
    tintAlpha: tier.tintAlpha
  }
}

export const BANANA_LIFETIME = 10
// ~Half the 3D boat hull width (boat hull is ~3.6 world units; 84px swim quad ≈ 1.98 world units).
export const MAX_BANANA_HEIGHT = 84

export function clampSwimmerY(tierId, y) {
  const tier = AQUARIUM_TIERS[clamp(tierId, 0, AQUARIUM_TIERS.length - 1)]
  return clamp(y, tier.roamY[0], tier.roamY[1])
}

export function canReachDepth(tierId, y) {
  const tier = AQUARIUM_TIERS[clamp(tierId, 0, AQUARIUM_TIERS.length - 1)]
  // Tolerance of 10px preserves a clean 13px separation between L0 (max 232) and L1–L4 (min 265).
  return y >= tier.roamY[0] - 10 && y <= tier.roamY[1] + 10
}

export function growFromBanana(currentHeight) {
  return Math.min(MAX_BANANA_HEIGHT, currentHeight + 10)
}

export function boatDraftOffset(boardedCount) {
  return clamp(Math.log2(1 + Math.max(0, boardedCount)) * 3.2, 0, 18)
}

// Fixed open-deck standing zone to the right of the stern cabin (cabin ends at x=-0.57
// in boat space, so deck centers stay strictly in dx ∈ [-6, +46] px with 3D z-depth rows).
// Passengers keep a constant natural size; once the open deck is full, earlier arrivals
// step into the stern cabin (`inCabin: true`) instead of shrinking everyone.
export const DECK_VISIBLE_CAPACITY = 12

const DECK_TEMPLATE = [
  // Front, middle, and back depth rows standing directly on the open grass deck (9 spots)
  { dx: 18, dy: 0, dz: 0.34 },
  { dx: -2, dy: 0, dz: 0.36 },
  { dx: 38, dy: 0, dz: 0.36 },
  { dx: 8, dy: 0, dz: 0.02 },
  { dx: 28, dy: 0, dz: 0.02 },
  { dx: 45, dy: 0, dz: -0.02 },
  { dx: -4, dy: 0, dz: -0.32 },
  { dx: 18, dy: 0, dz: -0.34 },
  { dx: 38, dy: 0, dz: -0.32 },
  // Second tier perched above the open deck (3 spots, strictly clear of the left cabin)
  { dx: 18, dy: -0.52, dz: -0.08 },
  { dx: 2, dy: -0.52, dz: -0.06 },
  { dx: 34, dy: -0.52, dz: -0.06 }
]

export function computeDeckSlots(count, baseFigureHeight = 48, deckY = 186, minTopY = 16) {
  const total = Math.max(0, Math.floor(count))
  if (total === 0) return { slots: [], figureHeight: baseFigureHeight, cabinCount: 0 }

  const availHeight = Math.max(24, deckY - minTopY)
  const preferredH = clamp(baseFigureHeight * 0.84, 34, 46)
  // Respect vertical frame headroom once (for the 2-tier stack), never shrinking with count.
  const figureHeight = Math.min(preferredH, availHeight / 1.54)
  const cabinCount = Math.max(0, total - DECK_VISIBLE_CAPACITY)

  const slots = []
  for (let i = 0; i < total; i++) {
    if (i < cabinCount) {
      slots.push({ dx: -52, dy: 0, dz: 0, h: figureHeight, inCabin: true })
    } else {
      const spot = DECK_TEMPLATE[i - cabinCount]
      slots.push({ dx: spot.dx, dy: spot.dy * figureHeight, dz: spot.dz, h: figureHeight, inCabin: false })
    }
  }
  return { slots, figureHeight, cabinCount }
}
