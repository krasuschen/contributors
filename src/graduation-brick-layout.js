const wallWidth = 1592
const wallHeight = 555
const centerX = 900
const centerY = 330 + wallHeight / 2
const courseAspect = 2.5

export function arrangePhotoBricks(contributors) {
  const count = contributors.length
  if (!count) return []

  const rows = count <= 3 ? 1 : Math.round(Math.sqrt(count * courseAspect * wallHeight / wallWidth))
  const perRow = Math.floor(count / rows)
  const sizes = Array(rows).fill(perRow)
  // Prefer odd front courses and even courses above them so joints alternate.
  let spare = count % rows
  for (const parity of [perRow % 2, 1 - perRow % 2]) {
    for (let row = parity; row < rows && spare > 0; row += 2) {
      sizes[row]++
      spare--
    }
  }

  // A course with the opposite parity needs half a brick of horizontal offset.
  const starts = sizes.map((size, row) => (1 - size) / 2 + ((size - 1 + row) % 2) / 2)
  const left = Math.min(...starts) - .5
  const right = Math.max(...starts.map((start, row) => start + sizes[row] - .5))
  const middle = (left + right) / 2
  const pitchX = Math.min(340, wallWidth / (right - left), wallHeight * courseAspect / rows)
  const pitchY = pitchX / courseAspect
  const mortar = pitchX * .024
  const w = pitchX - mortar
  const h = pitchY - mortar

  // Return by roster index so selection and merge records address the same brick.
  const ranked = contributors.map((member, index) => ({ member, index }))
    .sort((a, b) => b.member.count - a.member.count)
  const bricks = Array(count)
  let rank = 0
  for (const [row, size] of sizes.entries()) {
    const y = centerY + (rows / 2 - row - 1) * pitchY + mortar / 2
    const centers = Array.from({ length: size }, (_, col) => starts[row] + col - middle)
      .sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)
    for (const offset of centers) {
      const { index, member } = ranked[rank++]
      bricks[index] = { index, member, x: centerX + offset * pitchX - w / 2, y, w, h }
    }
  }
  return bricks
}
