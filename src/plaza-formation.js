export const FORMATION_LETTERS = ['D', 'I', 'F', 'Y']
export const PLAZA_CAPACITY = 126

// Compact 5-row retro italic glyphs for single-letter wall (< 38) and 5-tier stadium bleachers (38..86).
const GLYPHS_5 = {
  D: [
    '###.',
    '#..#',
    '#..#',
    '#..#',
    '###.'
  ],
  I: [
    '###',
    '.#.',
    '.#.',
    '.#.',
    '###'
  ],
  F: [
    '####',
    '#...',
    '###.',
    '#...',
    '#...'
  ],
  Y: [
    '#...#',
    '.#.#.',
    '..#..',
    '..#..',
    '..#..'
  ]
}

// High-resolution 7-row bold glyphs for the mass-card / choreography formation (>= 87).
const GLYPHS_7_BOLD = {
  D: [
    '#####.',
    '##..##',
    '##..##',
    '##..##',
    '##..##',
    '##..##',
    '#####.'
  ],
  I: [
    '####',
    '.##.',
    '.##.',
    '.##.',
    '.##.',
    '.##.',
    '####'
  ],
  F: [
    '#####',
    '##...',
    '##...',
    '####.',
    '##...',
    '##...',
    '##...'
  ],
  Y: [
    '##..##',
    '##..##',
    '.####.',
    '..##..',
    '..##..',
    '..##..',
    '..##..'
  ]
}

function countGlyphSet(set) {
  return FORMATION_LETTERS.reduce(
    (sum, ch) => sum + set[ch].join('').replaceAll('.', '').length,
    0
  )
}

export const FULL_WORD_THRESHOLD = countGlyphSet(GLYPHS_5) // 38 -> unlocks Tier 2 (5-tier bleacher DIFY)
export const BOLD_WORD_THRESHOLD = countGlyphSet(GLYPHS_7_BOLD) // 87 -> unlocks Tier 3 (7-row bold choreography DIFY)

const SINGLE_STEP_X = 2.05
const SINGLE_STEP_Z = 2.15
const SINGLE_SHEAR = 0.78
const STACK_Y = 2.48
const STACK_OFFSET_X = 0.16
const STACK_OFFSET_Z = -0.2

export function pickFormationLetter(random = Math.random) {
  const index = Math.floor(random() * FORMATION_LETTERS.length)
  return FORMATION_LETTERS[Math.max(0, Math.min(FORMATION_LETTERS.length - 1, index))]
}

export function formationTier(count) {
  if (count >= BOLD_WORD_THRESHOLD) return 'choreography'
  if (count >= FULL_WORD_THRESHOLD) return 'bleachers'
  return 'single'
}

export function effectiveSingleLetter(letter, count) {
  // Avoid sparse top-row split (e.g. "Y" has #...# on row 0) when there are fewer than 7 figures.
  if (count < 7 && letter === 'Y') return 'D'
  return GLYPHS_5[letter] ? letter : 'D'
}

export function resolveFormationLabel(letter, count) {
  return count >= FULL_WORD_THRESHOLD ? 'DIFY' : effectiveSingleLetter(letter, count)
}

function singleGlyphCells(letter) {
  const rows = GLYPHS_5[letter] || GLYPHS_5.D
  const rowCount = rows.length
  const colCount = rows[0].length
  const cells = []
  for (let row = 0; row < rowCount; row++) {
    for (let col = 0; col < colCount; col++) {
      if (rows[row][col] === '#') cells.push({ col, row, localCol: col, localCols: colCount })
    }
  }
  return { cells, rowCount, colCount }
}

function wordCells(glyphSet, gapCols) {
  const rowCount = glyphSet.D.length
  let colOffset = 0
  const parts = FORMATION_LETTERS.map((ch, letterIdx) => {
    const rows = glyphSet[ch]
    const width = rows[0].length
    const startCol = colOffset
    colOffset += width + gapCols
    return { rows, width, startCol, letterIdx }
  })
  const colCount = colOffset - gapCols
  const cells = []
  for (let row = 0; row < rowCount; row++) {
    for (const part of parts) {
      for (let localCol = 0; localCol < part.width; localCol++) {
        if (part.rows[row][localCol] === '#') {
          cells.push({
            col: part.startCol + localCol,
            row,
            localCol,
            localCols: part.width,
            letterIdx: part.letterIdx
          })
        }
      }
    }
  }
  return { cells, rowCount, colCount }
}

function singlePose(cell, layer, isTop) {
  if (layer === 0) return { pose: isTop ? 'stand' : 'base', tiltZ: 0 }
  if (isTop) {
    if (cell.row === 0) return { pose: 'cheer', tiltZ: 0 }
    if (cell.localCol === 0) return { pose: 'wing-left', tiltZ: 0.13 }
    if (cell.localCol === cell.localCols - 1) return { pose: 'wing-right', tiltZ: -0.13 }
    return { pose: 'cheer', tiltZ: 0 }
  }
  return { pose: 'stack', tiltZ: 0 }
}

// Tier 1 (< 38): Original single italic letter stacked wall with oblique camera.
function buildSingleLetterSlots(letter, count) {
  const chosen = effectiveSingleLetter(letter, count)
  const { cells, rowCount, colCount } = singleGlyphCells(chosen)
  const centerCol = (colCount - 1) / 2
  const centerRow = (rowCount - 1) / 2
  const cellCount = cells.length
  const slots = []

  for (let i = 0; i < count; i++) {
    const layer = Math.floor(i / cellCount)
    const cell = cells[i % cellCount]
    const isTop = i + cellCount >= count
    const relRow = cell.row - centerRow
    const x = (cell.col - centerCol) * SINGLE_STEP_X - relRow * SINGLE_SHEAR
    const z = relRow * SINGLE_STEP_Z
    const { pose, tiltZ } = singlePose(cell, layer, isTop)
    const scale = Math.max(0.86, 0.98 - layer * 0.03)

    slots.push({
      x: x + layer * STACK_OFFSET_X,
      y: 0.02 + layer * STACK_Y,
      z: z + layer * STACK_OFFSET_Z,
      rotationY: 0.08,
      tiltZ,
      scale,
      pose,
      layer,
      tier: 'single',
      zone: layer === 0 ? 'letter-base' : 'letter-stack',
      fullWord: false,
      col: cell.col,
      row: cell.row
    })
  }
  return slots
}

// Tier 2 (38..86): Compact 5-tier 3D stadium bleachers spelling bold upright DIFY;
// tight shoulder-to-shoulder spacing and grounded crystal step pillars give strong 3D volume,
// while extra figures (> 38) stand on elevated staggered back-risers so their full faces peek out.
function buildBleacherWordSlots(count) {
  const { cells, rowCount, colCount } = wordCells(GLYPHS_5, 1.65)
  const centerCol = (colCount - 1) / 2
  const centerRow = (rowCount - 1) / 2
  const stepX = 1.54
  const stepZ = 2.05
  const riseY = 2.42
  const baseElevation = 0.38
  const cellCount = cells.length
  const slots = []

  for (let i = 0; i < count; i++) {
    const depthLayer = Math.floor(i / cellCount)
    const cell = cells[i % cellCount]
    const tierStep = (rowCount - 1) - cell.row
    const x = (cell.col - centerCol) * stepX + depthLayer * 0.42
    const y = baseElevation + tierStep * riseY + depthLayer * 1.28
    const z = (cell.row - centerRow) * stepZ - depthLayer * 1.05
    const isFront = depthLayer === 0
    const pose = cell.row === 0 && isFront
      ? 'cheer'
      : (depthLayer > 0 ? 'cheer' : (cell.localCol === 0 ? 'wing-left' : cell.localCol === cell.localCols - 1 ? 'wing-right' : 'stand'))

    slots.push({
      x,
      y,
      z,
      rotationY: 0,
      tiltX: 0,
      tiltZ: 0,
      headPitch: 0,
      scale: isFront ? 1.04 : 0.96,
      pose,
      layer: depthLayer,
      tier: 'bleachers',
      zone: isFront ? 'letter-base' : 'letter-stack',
      fullWord: true,
      hasPad: isFront,
      padGrounded: isFront,
      padSize: [stepX * 0.98, 0.24, stepZ * 0.86],
      col: cell.col,
      row: cell.row
    })
  }
  return slots
}

// Tier 3 (>= 87): High-precision 7-row bold DIFY stadium choreography formation on the ground plane
// with soft glowing floor tiles; every figure tilts their head up toward the overhead camera so faces & smiles shine.
function buildChoreographyWordSlots(count) {
  const { cells, rowCount, colCount } = wordCells(GLYPHS_7_BOLD, 1.9)
  const centerCol = (colCount - 1) / 2
  const centerRow = (rowCount - 1) / 2
  const stepX = 1.66
  const stepZ = 2.2
  const cellCount = cells.length
  const slots = []

  for (let i = 0; i < count; i++) {
    const layer = Math.floor(i / cellCount)
    const cell = cells[i % cellCount]
    const x = (cell.col - centerCol) * stepX + layer * 0.14
    const y = 0.02 + layer * 2.05
    const z = (cell.row - centerRow) * stepZ - layer * 0.28
    const isTop = i + cellCount >= count
    const pose = layer > 0 ? 'cheer' : (isTop && cell.row === 0 ? 'cheer' : 'stand')

    slots.push({
      x,
      y,
      z,
      rotationY: 0,
      tiltX: -0.09,
      tiltZ: 0,
      headPitch: -0.56,
      scale: layer === 0 ? 0.88 : 0.82,
      pose,
      layer,
      tier: 'choreography',
      zone: layer === 0 ? 'letter-base' : 'letter-stack',
      fullWord: true,
      hasPad: layer === 0,
      padSize: [stepX * 0.94, 0.14, stepZ * 0.82],
      col: cell.col,
      row: cell.row
    })
  }
  return slots
}

export function buildFormationSlots(letter, count) {
  if (count <= 0) return []
  const tier = formationTier(count)
  if (tier === 'choreography') return buildChoreographyWordSlots(count)
  if (tier === 'bleachers') return buildBleacherWordSlots(count)
  return buildSingleLetterSlots(letter, count)
}

export function letterWallCapacity(letter) {
  if (letter === 'DIFY-BOLD') {
    const { cells } = wordCells(GLYPHS_7_BOLD, 1.9)
    return { base: cells.length, total: cells.length * 2 }
  }
  if (letter === 'DIFY') {
    const { cells } = wordCells(GLYPHS_5, 1.8)
    return { base: cells.length, total: cells.length * 2 }
  }
  const { cells } = singleGlyphCells(letter)
  return { base: cells.length, total: cells.length * 2 }
}

export function formationBounds(slots) {
  if (!slots.length) {
    return { minX: -5, maxX: 5, minZ: -5, maxZ: 5, spanX: 10, spanZ: 10, centerX: 0, centerZ: 0, maxY: 3.5 }
  }
  let minX = Infinity, maxX = -Infinity
  let minZ = Infinity, maxZ = -Infinity
  let maxY = 0
  for (const s of slots) {
    const pad = 1.05 * s.scale
    minX = Math.min(minX, s.x - pad)
    maxX = Math.max(maxX, s.x + pad)
    minZ = Math.min(minZ, s.z - pad)
    maxZ = Math.max(maxZ, s.z + pad)
    maxY = Math.max(maxY, s.y + 3.45 * s.scale)
  }
  return {
    minX,
    maxX,
    minZ,
    maxZ,
    spanX: maxX - minX,
    spanZ: maxZ - minZ,
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
    maxY
  }
}
