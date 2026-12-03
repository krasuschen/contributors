import { BufferGeometry, Box3, Float32BufferAttribute, Vector3 } from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { counts, pairedParts, setPartAsset } from './figurine.js'

const manifests = new Map()
const pending = new Map()
const fitted = new Set()
const loader = new GLTFLoader()

export function fitMesh(scene, rotation, minY = -1) {
  scene.rotation.set(...rotation)
  scene.updateMatrixWorld(true)
  const geometry = []
  scene.traverse(node => {
    if (!node.isMesh) return
    const source = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry
    const copy = new BufferGeometry()
    copy.setAttribute('position', source.attributes.position.clone())
    if (source.attributes.normal) copy.setAttribute('normal', source.attributes.normal.clone())
    else copy.computeVertexNormals()
    copy.applyMatrix4(node.matrixWorld)
    geometry.push(copy)
    if (source !== node.geometry) source.dispose()
  })
  if (!geometry.length) throw new Error('Mesh has no geometry')
  const combined = mergeGeometries(geometry)
  geometry.forEach(item => item.dispose())
  combined.computeBoundingBox()
  const box = combined.boundingBox || new Box3()
  const center = box.getCenter(new Vector3())
  const size = box.getSize(new Vector3())
  if (![size.x, size.y, size.z].every(item => Number.isFinite(item) && item > 0.000001)) throw new Error('Mesh has invalid dimensions')
  combined.translate(-center.x, -center.y, -center.z)
  combined.scale(2 / size.x, 2 / size.y, 2 / size.z)
  if (minY === -1) return combined
  const trimmed = trimBelow(combined, minY)
  combined.dispose()
  return trimmed
}

function trimBelow(geometry, minY) {
  if (!Number.isFinite(minY) || minY < -1 || minY >= 1) throw new Error('Invalid normalized trim height')
  const { position, normal } = geometry.attributes
  const positions = []
  const normals = []
  for (let index = 0; index < position.count; index += 3) {
    const face = [0, 1, 2].map(i => ({ point: new Vector3().fromBufferAttribute(position, index + i), normal: new Vector3().fromBufferAttribute(normal, index + i) }))
    const clipped = []
    for (const [i, a] of face.entries()) {
      const b = face[(i + 1) % 3]
      if (a.point.y >= minY) clipped.push(a)
      if ((a.point.y < minY && b.point.y > minY) || (a.point.y > minY && b.point.y < minY)) {
        const fraction = (minY - a.point.y) / (b.point.y - a.point.y)
        clipped.push({ point: a.point.clone().lerp(b.point, fraction), normal: a.normal.clone().lerp(b.normal, fraction).normalize() })
      }
    }
    for (let i = 1; i + 1 < clipped.length; i++) {
      for (const vertex of [clipped[0], clipped[i], clipped[i + 1]]) {
        positions.push(...vertex.point)
        normals.push(...vertex.normal)
      }
    }
  }
  if (!positions.length) throw new Error('The trim removed the entire mesh')
  const trimmed = new BufferGeometry()
  trimmed.setAttribute('position', new Float32BufferAttribute(positions, 3))
  trimmed.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  return trimmed
}

function reflectedGeometry(geometry) {
  const reflected = geometry.clone().scale(-1, 1, 1)
  for (const attribute of Object.values(reflected.attributes)) {
    for (let i = 0; i < attribute.count; i += 3) {
      const x = attribute.getX(i)
      const y = attribute.getY(i)
      const z = attribute.getZ(i)
      attribute.setXYZ(i, attribute.getX(i + 1), attribute.getY(i + 1), attribute.getZ(i + 1))
      attribute.setXYZ(i + 1, x, y, z)
    }
  }
  return reflected
}

function fetchModel(path) {
  return fetch(path, { signal: AbortSignal.timeout(8000) })
}

function manifestFor(base) {
  if (!manifests.has(base)) {
    const request = fetchModel(`${base}models/meshy-parts.json`).then(async response => {
      if (!response.ok) throw new Error('Model manifest unavailable')
      const manifest = await response.json()
      if (!Array.isArray(manifest)) throw new Error('Invalid model manifest')
      return manifest.filter(entry => {
        const { part, index, file, rotation = [0, 0, 0] } = entry || {}
        return Object.hasOwn(counts, part) && Number.isInteger(index) && index >= 0 && index < counts[part] &&
          file === `${part}-${index}.glb` && Array.isArray(rotation) && rotation.length === 3 && rotation.every(Number.isFinite)
      })
    }).catch(() => {
      manifests.delete(base)
      return []
    })
    manifests.set(base, request)
  }
  return manifests.get(base)
}

function loadPart(base, { part, index, file, minY, rotation = [0, 0, 0] }) {
  const url = `${base}models/${file}`
  if (fitted.has(url)) return 1
  if (!pending.has(url)) {
    const request = fetchModel(url).then(async response => {
      if (!response.ok) return 0
      const gltf = await loader.parseAsync(await response.arrayBuffer(), '')
      const geometry = fitMesh(gltf.scene, rotation, minY)
      if (part === 'hair' || part === 'body' || part === 'arms') toCreasedNormals(geometry)
      setPartAsset(part, index, geometry, pairedParts.has(part) ? reflectedGeometry(geometry) : geometry)
      fitted.add(url)
      return 1
    }).catch(() => 0).finally(() => pending.delete(url))
    pending.set(url, request)
  }
  return pending.get(url)
}

export async function loadParts(base, selection = null) {
  const figures = selection && (Array.isArray(selection) ? selection : [selection])
  if (figures && !figures.length) return 0
  const manifest = await manifestFor(base)
  const wanted = figures && new Set(figures.flatMap(figure => Object.keys(counts).map(part => `${part}:${figure[part]}`)))
  const entries = wanted ? manifest.filter(({ part, index }) => wanted.has(`${part}:${index}`)) : manifest
  let loaded = 0
  for (let i = 0; i < entries.length; i += 4) {
    const results = await Promise.all(entries.slice(i, i + 4).map(entry => loadPart(base, entry)))
    loaded += results.reduce((count, result) => count + result, 0)
  }
  return loaded
}
