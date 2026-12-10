import { containsPRCube, drawPRBlock, heldPRLimit } from './graduation-photo-blocks.js'

// Place the oldest overflow at the base of each stack. Fill from the two
// sides of the shoes toward the center before adding a higher course.
export function floorPRBlocks(records, seed) {
  const count = (records?.length ?? 0) - heldPRLimit
  if (count <= 0) return []
  const span = 136, maxHeight = 46
  const aspect = 1.33, levelRise = .74
  const columns = Math.max(3, Math.round(Math.sqrt(count * span * levelRise / (maxHeight * aspect))))
  const rows = Math.ceil(count / columns)
  const pitch = span / columns
  const h = Math.min(26, pitch * .94 / aspect, maxHeight / (1 + (rows - 1) * levelRise))
  const w = h * aspect
  const blocks = []
  for (let i = 0; i < count; i++) {
    const slot = i % columns
    const level = Math.floor(i / columns)
    const fromLeft = (slot + seed) % 2 === 0
    const edge = Math.floor(slot / 2)
    const column = fromLeft ? edge : columns - 1 - edge
    const record = records[records.length - 1 - i]
    const variation = (Math.imul(record.number, 2654435761) ^ seed) >>> 0
    const offset = ((variation % 101) / 100 - .5) * w * .12
    const tilt = (((variation >>> 8) % 101) / 100 - .5) * .14
    const x = 4 + pitch * (column + .5) + offset
    const depth = 1 - Math.abs(2 * (column + .5) / columns - 1)
    const base = 160 + depth * 5 + ((column + seed) % 3)
    const y = base - h / 2 - level * h * levelRise
    blocks.push({ x, y, w, h, tilt, record, onGround: level === 0, blue: (level + column + seed) % 2 === 0 })
  }
  return blocks
}

export function drawFloorPile(ctx, blocks) {
  ctx.fillStyle = '#424f732e'
  for (const block of blocks) {
    if (!block.onGround) break
    ctx.beginPath()
    ctx.ellipse(block.x + block.w * .05, block.y + block.h * .48, block.w * .53, block.h * .10, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const { record, x, y, w, h, tilt, blue } of blocks) {
    drawPRBlock(ctx, record.number, x, y, w, h, tilt, blue)
  }
}

export function containsFloorBlock(blocks, x, y) {
  if (!blocks?.length || x < 0 || x > 144 || y < 110 || y > 170) return false
  return blocks.some(block => {
    const dx = x - block.x, dy = y - block.y
    const cos = Math.cos(block.tilt), sin = Math.sin(block.tilt)
    return containsPRCube(dx * cos + dy * sin, dy * cos - dx * sin, block.w, block.h)
  })
}
