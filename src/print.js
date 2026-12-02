import { Box3, Triangle, Vector3 } from 'three'
import { makeFigure, printBase } from './figurine.js'

const verts = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]
const tetrahedra = [[0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6]]
const sides = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]]

function sampledVolume(figure) {
  const group = makeFigure(figure, { painted: false })
  group.add(printBase())
  group.updateMatrixWorld(true)
  const box = new Box3().setFromObject(group, true)
  const grid = 88 / (box.max.y - box.min.y)
  const dimensions = box.getSize(new Vector3()).multiplyScalar(grid)
  const width = Math.ceil(dimensions.x) + 9
  const height = Math.ceil(dimensions.y) + 9
  const depth = Math.ceil(dimensions.z) + 9
  const slice = width * height
  const length = slice * depth
  const index = (x, y, z) => x + y * width + z * slice
  const volume = new Uint8Array(length)
  const triangle = new Triangle()
  const bounds = new Box3()
  const cube = new Box3()
  const buffer = [new Vector3(), new Vector3(), new Vector3()]
  const margin = new Vector3(4, 4, 4)
  function voxel(point, geometry, at, matrix) {
    return point.fromBufferAttribute(geometry.attributes.position, geometry.index?.getX(at) ?? at)
      .applyMatrix4(matrix).sub(box.min).multiplyScalar(grid).add(margin)
  }
  group.traverse(mesh => {
    if (!mesh.isMesh) return
    const geometry = mesh.geometry
    const count = geometry.index?.count ?? geometry.attributes.position.count
    for (let i = 0; i < count; i += 3) {
      buffer.forEach((point, offset) => voxel(point, geometry, i + offset, mesh.matrixWorld))
      triangle.set(...buffer)
      bounds.setFromPoints(buffer)
      for (let z = Math.floor(bounds.min.z - 0.52); z <= bounds.max.z + 0.52; z++) {
        for (let y = Math.floor(bounds.min.y - 0.52); y <= bounds.max.y + 0.52; y++) {
          for (let x = Math.floor(bounds.min.x - 0.52); x <= bounds.max.x + 0.52; x++) {
            const cell = index(x, y, z)
            if (volume[cell]) continue
            cube.min.set(x - 0.52, y - 0.52, z - 0.52)
            cube.max.set(x + 0.52, y + 0.52, z + 0.52)
            if (cube.intersectsTriangle(triangle)) volume[cell] = 1
          }
        }
      }
    }
  })
  const queue = new Int32Array(length)
  const pointAt = at => [at % width, Math.floor(at / width) % height, Math.floor(at / slice)]
  function adjacent(at, callback) {
    const [x, y, z] = pointAt(at)
    for (const [dx, dy, dz] of sides) {
      const a = x + dx
      const b = y + dy
      const c = z + dz
      if (a >= 0 && b >= 0 && c >= 0 && a < width && b < height && c < depth) callback(index(a, b, c))
    }
  }
  function flood(start, match, color) {
    let end = 1
    queue[0] = start
    volume[start] = color
    for (let cursor = 0; cursor < end; cursor++) {
      adjacent(queue[cursor], neighbor => {
        if (volume[neighbor] !== match) return
        volume[neighbor] = color
        queue[end++] = neighbor
      })
    }
    return end
  }
  flood(0, 0, 2)
  for (let i = 0; i < length; i++) volume[i] = volume[i] === 2 ? 0 : 1
  let biggest = 0
  let largest = null
  for (let i = 0; i < length; i++) {
    if (volume[i] !== 1) continue
    const count = flood(i, 1, 3)
    if (count <= biggest) continue
    biggest = count
    largest = queue.slice(0, count)
  }
  if (!largest) throw new Error('The figure has no solid volume')
  const parents = new Int32Array(length).fill(-2)
  queue.set(largest)
  let end = largest.length
  let unconnected = 0
  for (const item of largest) {
    parents[item] = -1
    volume[item] = 4
  }
  for (const item of volume) if (item === 3) unconnected++
  for (let head = 0; head < end && unconnected; head++) {
    adjacent(queue[head], at => {
      if (parents[at] !== -2) return
      parents[at] = queue[head]
      if (volume[at] === 3) {
        unconnected -= floodIsland(at)
        for (let point = parents[at]; point >= 0 && volume[point] !== 4; point = parents[point]) {
          const [x, y, z] = pointAt(point)
          for (const [dx, dy, dz] of sides) {
            const n = index(x + dx, y + dy, z + dz)
            if (volume[n] === 0) volume[n] = 1
          }
          volume[point] = 1
        }
      }
      queue[end++] = at
    })
  }
  function floodIsland(start) {
    const pending = [start]
    volume[start] = 4
    for (let cursor = 0; cursor < pending.length; cursor++) {
      adjacent(pending[cursor], next => {
        if (volume[next] !== 3) return
        pending.push(next)
        volume[next] = 4
      })
    }
    return pending.length
  }
  return { width, height, depth, index, volume }
}

function makeSurface({ width, height, depth, index, volume }) {
  const density = new Uint8Array(volume.length)
  for (let z = 1; z < depth - 1; z++) {
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let score = volume[index(x, y, z)] ? 5 : 0
        for (const [dx, dy, dz] of sides) if (volume[index(x + dx, y + dy, z + dz)]) score++
        density[index(x, y, z)] = score
      }
    }
  }
  const triangles = []
  const cut = 5.5
  const cross = new Vector3()
  const delta = new Vector3()
  const reference = new Vector3()
  for (let z = 0; z < depth - 1; z++) {
    for (let y = 0; y < height - 1; y++) {
      for (let x = 0; x < width - 1; x++) {
        const values = verts.map(([dx, dy, dz]) => density[index(x + dx, y + dy, z + dz)])
        if (values.every(value => value < cut) || values.every(value => value > cut)) continue
        function edge(a, b) {
          const t = (cut - values[a]) / (values[b] - values[a])
          return new Vector3(x + verts[a][0] + (verts[b][0] - verts[a][0]) * t, y + verts[a][1] + (verts[b][1] - verts[a][1]) * t, z + verts[a][2] + (verts[b][2] - verts[a][2]) * t)
        }
        function emit(a, b, c, inner) {
          reference.set(x + verts[inner][0], y + verts[inner][1], z + verts[inner][2]).sub(a)
          cross.subVectors(b, a).cross(delta.subVectors(c, a))
          triangles.push(cross.dot(reference) > 0 ? [a, c, b] : [a, b, c])
        }
        for (const tetra of tetrahedra) {
          const inside = tetra.filter(point => values[point] > cut)
          const outside = tetra.filter(point => values[point] < cut)
          if (inside.length === 1) emit(...outside.map(point => edge(inside[0], point)), inside[0])
          if (outside.length === 1) emit(...inside.map(point => edge(outside[0], point)), inside[0])
          if (inside.length === 2) {
            const a = edge(inside[0], outside[0])
            const b = edge(inside[0], outside[1])
            const c = edge(inside[1], outside[0])
            const d = edge(inside[1], outside[1])
            emit(a, b, c, inside[0])
            emit(b, d, c, inside[0])
          }
        }
      }
    }
  }
  return triangles
}

export function printableSTL(figure, height = 80) {
  const triangles = makeSurface(sampledVolume(figure))
  if (!triangles.length) throw new Error('The figure has no printable surface')
  const bounds = new Box3()
  for (const face of triangles) for (const point of face) bounds.expandByPoint(point)
  const center = bounds.getCenter(new Vector3())
  const scale = height / (bounds.max.y - bounds.min.y)
  const bytes = new ArrayBuffer(84 + triangles.length * 50)
  new Uint8Array(bytes).set(new TextEncoder().encode('Dify Contributor Plaza | millimeters | Z-up'))
  const view = new DataView(bytes)
  view.setUint32(80, triangles.length, true)
  const a = new Vector3()
  const b = new Vector3()
  const c = new Vector3()
  const normal = new Vector3()
  const delta = new Vector3()
  const convert = (target, point) => target.set((point.x - center.x) * scale, (center.z - point.z) * scale, (point.y - bounds.min.y) * scale)
  triangles.forEach((face, index) => {
    convert(a, face[0])
    convert(b, face[1])
    convert(c, face[2])
    normal.subVectors(b, a).cross(delta.subVectors(c, a)).normalize()
    const values = [...normal, ...a, ...b, ...c]
    for (let i = 0; i < values.length; i++) view.setFloat32(84 + index * 50 + i * 4, values[i], true)
  })
  return bytes
}
