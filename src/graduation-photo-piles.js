import { drawPRBlock, heldPRLimit } from './graduation-photo-blocks.js'

// Work in the same 144 × 168 tile as the figure. Fill the two sides of the
// shoes first, then the foreground. Larger piles use smaller individual blocks.
export function floorPRBlocks(records, seed) {
  const count = (records?.length ?? 0) - heldPRLimit
  if (count <= 0) return []
  const span = 138, maxHeight = 42
  const columns = Math.max(3, Math.ceil(Math.sqrt(count * span * .80 / (maxHeight * 3))))
  const rows = Math.ceil(count / columns)
  const pitch = span / columns
  const w = Math.min(40, pitch * .88)
  const h = Math.min(w / 3, maxHeight / (1 + (rows - 1) * .80))
  const blocks = []
  for (let i = 0; i < count; i++) {
    const slot = i % columns
    const level = Math.floor(i / columns)
    const fromLeft = (slot + seed) % 2 === 0
    const edge = Math.floor(slot / 2)
    const column = fromLeft ? edge : columns - 1 - edge
    // Oldest on the bottom, more recent overflow on top.
    const record = records[records.length - 1 - i]
    const variation = (Math.imul(record.number, 2654435761) ^ seed) >>> 0
    const offset = ((variation % 101) / 100 - .5) * w * .13
    const tilt = (((variation >>> 8) % 101) / 100 - .5) * .24
    const x = 3 + pitch * (column + .5) + offset
    const depth = 1 - Math.abs(2 * (column + .5) / columns - 1)
    const y = 161 + depth * 6 - h / 2 - level * h * .80
    blocks.push({ x, y, w, h, tilt, record, onGround: level === 0, blue: (level + column + seed) % 2 === 0 })
  }
  return blocks
}

export function drawFloorPile(ctx, blocks) {
  // A short contact shadow seats each stack on the same riser as its author.
  ctx.fillStyle = '#5a65863b'
  for (const block of blocks) {
    if (!block.onGround) break
    ctx.beginPath()
    ctx.ellipse(block.x + 1, block.y + block.h / 2, block.w * .56, block.h * .16, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  for (const { record, x, y, w, h, tilt, blue } of blocks) {
    drawPRBlock(ctx, record.number, x, y, w, h, tilt, blue)
  }
}

export function containsFloorBlock(blocks, x, y) {
  if (!blocks?.length || x < 0 || x > 144 || y < 112 || y > 170) return false
  return blocks.some(block => {
    const dx = x - block.x, dy = y - block.y
    const cos = Math.cos(block.tilt), sin = Math.sin(block.tilt)
    return Math.abs(dx * cos + dy * sin) <= block.w / 2 &&
      Math.abs(dy * cos - dx * sin) <= block.h / 2
  })
}
