const layoutWidth = 1592
const layoutHeight = 555
const centerX = 900
const centerY = 330 + layoutHeight / 2
const blockAspect = 2.5

export function arrangePhotoBlocks(contributors) {
  const count = contributors.length
  if (!count) return []

  const rows = count <= 3 ? 1 : Math.round(Math.sqrt(count * blockAspect * layoutHeight / layoutWidth))
  const perRow = Math.floor(count / rows)
  const sizes = Array(rows).fill(perRow)
  // Alternate row lengths to keep the rows staggered.
  let spare = count % rows
  for (const parity of [perRow % 2, 1 - perRow % 2]) {
    for (let row = parity; row < rows && spare > 0; row += 2) {
      sizes[row]++
      spare--
    }
  }

  // A row with the opposite parity needs half a block of horizontal offset.
  const starts = sizes.map((size, row) => (1 - size) / 2 + ((size - 1 + row) % 2) / 2)
  const left = Math.min(...starts) - .5
  const right = Math.max(...starts.map((start, row) => start + sizes[row] - .5))
  const middle = (left + right) / 2
  const pitchX = Math.min(340, layoutWidth / (right - left), layoutHeight * blockAspect / rows)
  const pitchY = pitchX / blockAspect
  const gap = pitchX * .042
  const w = pitchX - gap
  const h = pitchY - gap

  // Return by roster index so selection and merge records address the same block.
  const ranked = contributors.map((member, index) => ({ member, index }))
    .sort((a, b) => b.member.count - a.member.count)
  const blocks = Array(count)
  let rank = 0
  for (const [row, size] of sizes.entries()) {
    const y = centerY + (rows / 2 - row - 1) * pitchY + gap / 2
    const first = starts[row] - middle
    const columns = Array.from({ length: size }, (_, col) => col)
      .sort((a, b) => Math.abs(first + a) - Math.abs(first + b) || a - b)
    for (const col of columns) {
      const { index, member } = ranked[rank++]
      const x = centerX + (first + col) * pitchX - w / 2
      blocks[index] = { index, member, x, y, w, h, blue: (row + col) % 3 === 0 }
    }
  }
  return blocks
}
