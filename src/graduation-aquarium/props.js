import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { FLOOR_Y, PROP_ANCHORS } from './geometry.js'
import { pineappleMaterial, roofTileMaterial, stoneMaterial } from './materials.js'

// Collapse static primitive meshes sharing a material into one BufferGeometry per material
// so detailed architectural props cost ~10 draw calls instead of ~200.
// Every builder places meshes the same way, so they share one placer instead of each
// defining its own near-identical local `add`.
function placer(group, interactive) {
  return (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new T.Mesh(geo, mat)
    mesh.position.set(x, y, z)
    if (rx || ry || rz) mesh.rotation.set(rx, ry, rz)
    if (interactive) mesh.userData.interactive = interactive
    group.add(mesh)
    return mesh
  }
}

function mergeStaticMeshes(group, keep = new Set()) {
  const buckets = new Map()
  const toRemove = []
  for (const child of group.children) {
    if (!child.isMesh || keep.has(child)) continue
    child.updateMatrix()
    const g = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone()
    g.applyMatrix4(child.matrix)
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name)
    }
    if (!g.attributes.normal) g.computeVertexNormals()
    if (!buckets.has(child.material)) buckets.set(child.material, [])
    buckets.get(child.material).push(g)
    toRemove.push(child)
  }
  for (const child of toRemove) {
    group.remove(child)
    child.geometry.dispose()
  }
  for (const [mat, geos] of buckets) {
    const merged = mergeGeometries(geos, false)
    for (const g of geos) g.dispose()
    if (!merged) continue
    const mesh = new T.Mesh(merged, mat)
    if (group.userData.interactive) mesh.userData.interactive = group.userData.interactive
    group.add(mesh)
  }
}

// A mossy green outflow pipe tucked into a back corner: plain primitives only, with no
// marks, text or character likeness, so it stays a generic piece of drainage.
export function buildOutflowPipe() {
  const group = new T.Group()
  group.position.set(PROP_ANCHORS.outflowPipe.x, FLOOR_Y + 0.1, PROP_ANCHORS.outflowPipe.z)
  group.rotation.y = 0.2

  const body = stoneMaterial({ base: '#3da83d', seed: 101, contrast: 0.22, bumpScale: 0.035, cracks: 2 })
  const lip = stoneMaterial({ base: '#4ec04e', seed: 103, contrast: 0.2, bumpScale: 0.035, cracks: 2 })
  const mouth = new T.MeshStandardMaterial({ color: '#15381a', roughness: 0.85 })
  const mossMat = new T.MeshStandardMaterial({ color: '#7ea893', roughness: 0.94 })

  const add = placer(group)

  add(new T.CylinderGeometry(0.62, 0.66, 1.72, 22), body, 0, 0.86, 0)
  add(new T.CylinderGeometry(0.8, 0.8, 0.44, 22), lip, 0, 1.92, 0)
  add(new T.CylinderGeometry(0.84, 0.84, 0.08, 22), body, 0, 1.74, 0)
  add(new T.CylinderGeometry(0.61, 0.61, 0.1, 22), mouth, 0, 2.11, 0)

  for (const [mx, my, mz, sx, sy, sz] of [
    [-0.58, 0.3, 0.42, 0.34, 0.2, 0.14], [0.52, 0.5, 0.42, 0.24, 0.16, 0.12], [0.1, 0.16, -0.66, 0.3, 0.16, 0.12]
  ]) {
    const moss = add(new T.SphereGeometry(1, 16, 12), mossMat, mx, my, mz)
    moss.scale.set(sx, sy, sz)
  }
  return group
}

// Simplified 3-tower coastal stone keep: stepped plinth, central blue-tiled gable hall,
// crenellated walls, three square corner towers with blue-shingle pyramid roofs (farthest
// back-left corner omitted), plain arched timber gate, and one fluttering blue pennant.
export function buildBarracks() {
  const group = new T.Group()
  group.position.set(PROP_ANCHORS.barracks.x, FLOOR_Y + 0.12, PROP_ANCHORS.barracks.z)
  group.rotation.y = -0.46
  group.userData.interactive = 'barracks'

  const wallMat = stoneMaterial({ base: '#9fa4ac', seed: 41, contrast: 0.24, bumpScale: 0.065, cracks: 4 })
  const quoinMat = stoneMaterial({ base: '#b2b7bf', seed: 13, contrast: 0.2, bumpScale: 0.065, cracks: 3 })
  const plinthMat = stoneMaterial({ base: '#8c9199', seed: 19, contrast: 0.22, bumpScale: 0.06, cracks: 3 })
  const tileMat = roofTileMaterial({ repeatX: 2.5, repeatY: 2 })
  const gableTileMat = roofTileMaterial({ repeatX: 2, repeatY: 1.8 })
  const doorMat = stoneMaterial({ base: '#5a4028', seed: 73, contrast: 0.24, bumpScale: 0.05, cracks: 2 })
  const darkMat = new T.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.88 })
  const ironMat = new T.MeshStandardMaterial({ color: '#3b3e47', roughness: 0.5, metalness: 0.36 })
  const pennantMat = new T.MeshStandardMaterial({ color: '#3466d6', roughness: 0.55, side: T.DoubleSide })

  const add = placer(group, 'barracks')
  const box = (mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => {
    const mesh = add(new T.BoxGeometry(1, 1, 1), mat, x, y, z)
    mesh.scale.set(sx, sy, sz)
    mesh.rotation.set(rx, ry, rz)
    return mesh
  }

  // Stepped square fortress base & front entry stairs
  box(plinthMat, 0, 0.14, 0, 3.85, 0.28, 3.85)
  box(quoinMat, 0, 0.31, 0, 3.55, 0.1, 3.55)
  box(quoinMat, 0, 0.1, 2.02, 1.38, 0.2, 0.42)
  box(wallMat, 0, 0.24, 1.88, 1.24, 0.14, 0.28)

  // --- 1. CENTRAL HALL & BLUE-SHINGLE GABLE ROOF ---
  box(wallMat, 0, 1.12, 0, 2.25, 1.66, 3.16)
  const gableShape = new T.Shape()
  gableShape.moveTo(-1.05, 0)
  gableShape.lineTo(1.05, 0)
  gableShape.lineTo(0, 0.68)
  gableShape.closePath()
  const gableGeo = new T.ExtrudeGeometry(gableShape, { depth: 3.2, bevelEnabled: false })
  gableGeo.translate(0, 0, -1.6)
  add(gableGeo, wallMat, 0, 1.92, 0)
  box(quoinMat, 0, 1.94, 1.63, 2.16, 0.1, 0.1)
  const hallTilt = 0.6
  box(gableTileMat, -0.62, 2.26, 0, 1.48, 0.13, 3.1, 0, 0, hallTilt)
  box(gableTileMat, 0.62, 2.26, 0, 1.48, 0.13, 3.1, 0, 0, -hallTilt)

  // --- 2. FRONT ARCHED GATE ---
  const gateZ = 1.62
  box(quoinMat, 0, 0.92, gateZ, 1.28, 1.32, 0.18)
  box(quoinMat, 0, 1.66, gateZ + 0.04, 0.36, 0.2, 0.14)
  box(darkMat, 0, 0.84, gateZ + 0.05, 0.96, 1.14, 0.12)
  add(new T.CylinderGeometry(0.48, 0.48, 0.14, 18), darkMat, 0, 1.38, gateZ + 0.05).rotation.x = Math.PI / 2
  box(doorMat, 0, 0.82, gateZ + 0.09, 0.86, 1.08, 0.08)
  add(new T.CylinderGeometry(0.43, 0.43, 0.08, 18), doorMat, 0, 1.34, gateZ + 0.09).rotation.x = Math.PI / 2
  box(ironMat, 0, 0.86, gateZ + 0.14, 0.05, 1.06, 0.04)
  for (const by of [0.56, 1.04]) box(ironMat, 0, by, gateZ + 0.14, 0.86, 0.07, 0.04)

  // --- 3. CRENELLATED CURTAIN WALLS & OMITTED BACK-LEFT CORNER PARAPET ---
  for (const sx of [-1.46, 1.46]) {
    box(wallMat, sx, 1.04, 0, 0.42, 1.48, 1.56)
    box(quoinMat, sx, 1.82, 0, 0.48, 0.12, 1.62)
    for (const mz of [-0.46, 0, 0.46]) box(quoinMat, sx, 2.02, mz, 0.34, 0.28, 0.28)
  }
  box(wallMat, 0, 1.12, -1.46, 1.6, 1.52, 0.42)
  for (const mx of [-0.46, 0, 0.46]) box(quoinMat, mx, 2.02, -1.46, 0.28, 0.28, 0.34)
  // Low stone corner buttress closing the omitted farthest (-tOff, -tOff) corner cleanly
  box(wallMat, -1.24, 1.04, -1.24, 0.86, 1.48, 0.86)
  box(quoinMat, -1.24, 1.84, -1.24, 0.94, 0.14, 0.94)

  // --- 4. THREE CORNER TOWERS (OMITTING THE FARTHEST BACK-LEFT CORNER) ---
  const tOff = 1.24
  const towerPositions = [[-tOff, tOff], [tOff, tOff], [tOff, -tOff]]
  for (const [tx, tz] of towerPositions) {
    box(plinthMat, tx, 0.36, tz, 1.24, 0.26, 1.24)
    box(wallMat, tx, 1.44, tz, 1.08, 2.0, 1.08)
    // Single plain dark slit window per outward face
    const outX = tx > 0 ? 1 : -1
    const outZ = tz > 0 ? 1 : -1
    box(darkMat, tx, 1.46, tz + outZ * 0.54, 0.22, 0.38, 0.06)
    box(darkMat, tx + outX * 0.54, 1.46, tz, 0.06, 0.38, 0.22)
    // Soft cornice band + plain blue-shingle pyramid roof
    box(quoinMat, tx, 2.52, tz, 1.24, 0.16, 1.24)
    const roof = add(new T.ConeGeometry(1.0, 0.94, 4), tileMat, tx, 3.06, tz)
    roof.rotation.y = Math.PI / 4
  }

  // --- 5. SINGLE PLAIN PENNANT FLAG ON THE FRONT GABLE ---
  add(new T.CylinderGeometry(0.03, 0.036, 0.86, 8), ironMat, 0, 2.98, 1.48)
  const flagGeo = new T.PlaneGeometry(0.46, 0.26)
  flagGeo.translate(0.23, 0, 0)
  const flag = add(flagGeo, pennantMat, 0, 3.22, 1.48)

  mergeStaticMeshes(group, new Set([flag]))
  return { group, flag }
}

// A compact marine research / recovery boat: rounded cream hull, warm timber deck,
// stern cabin, bow railing with warm searchlight, side anchor & lifebuoy, and bow net-gun turret.
export function buildExcursionBoat() {
  const group = new T.Group()
  const hullMat = new T.MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.42, metalness: 0.03 })
  const trimMat = new T.MeshStandardMaterial({ color: '#2f55d8', roughness: 0.38, metalness: 0.05 })
  const deckMat = new T.MeshStandardMaterial({ color: '#d8b989', roughness: 0.78 })
  const inkMat = new T.MeshStandardMaterial({ color: '#2b3c76', roughness: 0.45 })
  const railMat = new T.MeshStandardMaterial({ color: '#d8e3f2', roughness: 0.32, metalness: 0.52 })
  const lampGlowMat = new T.MeshStandardMaterial({
    color: '#fff4bc', roughness: 0.2, emissive: '#ffcf54', emissiveIntensity: 0.85
  })
  const buoyMat = new T.MeshStandardMaterial({ color: '#eb5e34', roughness: 0.48 })

  // Hull with a rounded, slightly flared cross-section.
  const hullShape = new T.Shape()
  hullShape.moveTo(-1.78, 0.3)
  hullShape.lineTo(1.82, 0.3)
  hullShape.quadraticCurveTo(1.68, -0.42, 1.08, -0.46)
  hullShape.lineTo(-1.14, -0.46)
  hullShape.quadraticCurveTo(-1.72, -0.4, -1.78, 0.3)
  const hullGeo = new T.ExtrudeGeometry(hullShape, {
    depth: 1.56, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 3
  })
  hullGeo.center()
  const hull = new T.Mesh(hullGeo, hullMat)
  hull.position.set(0, -0.06, 0)
  group.add(hull)

  const add = placer(group)

  add(new T.BoxGeometry(3.3, 0.16, 1.74), trimMat, 0, -0.1, 0)
  add(new T.BoxGeometry(3.15, 0.09, 1.48), deckMat, 0, 0.24, 0)
  for (const sz of [-0.78, 0.78]) add(new T.BoxGeometry(3.2, 0.26, 0.1), hullMat, 0, 0.36, sz)

  // Stern cabin with a railed upper deck.
  add(new T.BoxGeometry(0.92, 0.54, 1.1), hullMat, -1.1, 0.53, 0)
  add(new T.BoxGeometry(1.06, 0.1, 1.24), trimMat, -1.1, 0.84, 0)
  add(new T.BoxGeometry(0.5, 0.24, 1.12), new T.MeshStandardMaterial({ color: '#bfe4ff', roughness: 0.16, metalness: 0.12 }), -1.08, 0.56, 0)

  // Bow bulwark, steel pulpit railing & warm forward searchlight.
  add(new T.BoxGeometry(0.22, 0.24, 1.62), hullMat, 1.66, 0.37, 0)
  add(new T.BoxGeometry(0.14, 0.06, 1.66), trimMat, 1.72, 0.5, 0)
  const railPosts = [[1.44, -0.74], [1.76, -0.58], [1.76, 0.58], [1.44, 0.74]]
  for (const [px, pz] of railPosts) {
    add(new T.CylinderGeometry(0.022, 0.022, 0.28, 8), railMat, px, 0.63, pz)
  }
  // Connect bow railing top bar across the three spans
  const up = new T.Vector3(0, 1, 0)
  for (let i = 0; i < railPosts.length - 1; i++) {
    const a = new T.Vector3(railPosts[i][0], 0.76, railPosts[i][1])
    const b = new T.Vector3(railPosts[i + 1][0], 0.76, railPosts[i + 1][1])
    const dir = b.clone().sub(a)
    const mid = a.clone().add(b).multiplyScalar(0.5)
    const bar = add(new T.CylinderGeometry(0.022, 0.022, dir.length() + 0.03, 8), railMat, mid.x, mid.y, mid.z)
    bar.quaternion.setFromUnitVectors(up, dir.normalize())
  }
  // Warm bow searchlight mounted opposite the starboard net-gun turret
  add(new T.CylinderGeometry(0.04, 0.055, 0.16, 10), inkMat, 1.72, 0.59, -0.22)
  const lampHousing = add(new T.CylinderGeometry(0.1, 0.12, 0.16, 12), inkMat, 1.76, 0.7, -0.22)
  lampHousing.rotation.z = -Math.PI / 2
  const lampLens = add(new T.SphereGeometry(0.09, 12, 10), lampGlowMat, 1.84, 0.7, -0.22)
  lampLens.scale.set(0.55, 1, 1)

  // Compact anchor hung on the camera-facing starboard bow flank
  const anchor = new T.Group()
  anchor.position.set(1.48, 0.14, 0.89)
  anchor.rotation.z = -0.12
  anchor.add(new T.Mesh(new T.CylinderGeometry(0.024, 0.024, 0.32, 8), inkMat))
  const stock = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 0.2, 8), inkMat)
  stock.position.set(0, 0.09, 0)
  stock.rotation.z = Math.PI / 2
  const ring = new T.Mesh(new T.TorusGeometry(0.045, 0.015, 6, 12), inkMat)
  ring.position.set(0, 0.19, 0)
  const fluke = new T.Mesh(new T.TorusGeometry(0.13, 0.025, 8, 14, Math.PI), inkMat)
  fluke.position.set(0, -0.04, 0)
  fluke.rotation.z = Math.PI
  anchor.add(stock, ring, fluke)
  group.add(anchor)

  // Orange-and-white lifebuoy mounted on the starboard hull flank
  const buoy = new T.Group()
  buoy.position.set(0.76, 0.18, 0.9)
  buoy.add(new T.Mesh(new T.TorusGeometry(0.15, 0.048, 10, 18), buoyMat))
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4
    const band = new T.Mesh(new T.BoxGeometry(0.06, 0.11, 0.11), hullMat)
    band.position.set(Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0)
    band.rotation.z = a
    buoy.add(band)
  }
  group.add(buoy)

  // Bow net-gun turret kept for the capture animation.
  const turret = new T.Group()
  turret.position.set(1.22, 0.42, 0.3)
  const base = new T.Mesh(new T.CylinderGeometry(0.18, 0.22, 0.2, 14), inkMat)
  const barrel = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 0.52, 12), trimMat)
  barrel.rotation.z = -Math.PI / 2.6
  barrel.position.set(0.18, 0.06, 0)
  // The net line starts at the barrel tip. Parenting an empty here means the stage reads
  // a world position instead of re-deriving the turret's offsets in its own coordinates.
  const muzzle = new T.Object3D()
  muzzle.position.set(0.42, 0.2, 0)
  turret.add(base, barrel, muzzle)
  group.add(turret)

  return { group, turret, muzzle }
}

// A curved glossy yellow banana dropped into the tank as fish food.
export function buildBanana() {
  const group = new T.Group()
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(-0.34, 0.24, 0),
    new T.Vector3(-0.1, -0.08, 0),
    new T.Vector3(0.16, -0.06, 0),
    new T.Vector3(0.36, 0.22, 0)
  ])
  const tubeGeo = new T.TubeGeometry(curve, 18, 0.135, 10, false)
  // Taper both ends of the banana gently along the curve length.
  const pos = tubeGeo.attributes.position
  const center = new T.Vector3()
  const v = new T.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const ringIdx = Math.floor(i / 11)
    const u = ringIdx / 18
    const taper = Math.sin(u * Math.PI) * 0.72 + 0.28
    curve.getPoint(u, center)
    v.fromBufferAttribute(pos, i).sub(center).multiplyScalar(taper).add(center)
    pos.setXYZ(i, v.x, v.y, v.z)
  }
  tubeGeo.computeVertexNormals()

  const peelMat = new T.MeshStandardMaterial({ color: '#ffe135', roughness: 0.32, metalness: 0.04, emissive: '#a87c00', emissiveIntensity: 0.12 })
  const stemMat = new T.MeshStandardMaterial({ color: '#5c3c1e', roughness: 0.85 })
  const body = new T.Mesh(tubeGeo, peelMat)
  const stem = new T.Mesh(new T.CylinderGeometry(0.032, 0.045, 0.14, 8), stemMat)
  stem.position.set(0.39, 0.28, 0)
  stem.rotation.z = -0.55
  const tip = new T.Mesh(new T.SphereGeometry(0.042, 8, 8), stemMat)
  tip.position.set(-0.35, 0.25, 0)
  group.add(body, stem, tip)
  return group
}

// Two weathered seafloor stones, about half the keep's height: a rounded rock dome with a
// small bronze weathervane, and an ancient Easter Island moai carved from volcanic rock.
// Both are real-world archaeological subjects modelled from primitives.
export function buildReefStones() {
  const group = new T.Group()
  group.position.set(PROP_ANCHORS.reefStones.x, FLOOR_Y + 0.16, PROP_ANCHORS.reefStones.z)
  group.rotation.y = 0.2

  const rockDomeMat = stoneMaterial({ base: '#784635', seed: 211, contrast: 0.26, bumpScale: 0.075, cracks: 5 })
  const moaiMat = stoneMaterial({ base: '#70777d', seed: 223, contrast: 0.28, bumpScale: 0.08, cracks: 5 })
  const moaiShadowMat = stoneMaterial({ base: '#3d4348', seed: 239, contrast: 0.2, bumpScale: 0.05, cracks: 2 })
  const bronzeMat = new T.MeshStandardMaterial({ color: '#8f6c42', roughness: 0.48, metalness: 0.25 })

  const add = placer(group)

  // 1. Half-sphere rock dome + tiny bronze weathervane (left)
  const rx = -1.58
  const dome = add(new T.SphereGeometry(0.68, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), rockDomeMat, rx, 0.04, 0.08)
  dome.scale.set(1.06, 0.78, 1.0)
  add(new T.CylinderGeometry(0.025, 0.03, 0.36, 6), bronzeMat, rx, 0.7, 0.08)
  add(new T.BoxGeometry(0.32, 0.04, 0.03), bronzeMat, rx, 0.84, 0.08, 0, 0.25)

  // 2. Ancient Easter Island moai statue (right): weathered volcanic stone only
  const mx = 0
  add(new T.BoxGeometry(1.1, 0.22, 0.76), moaiMat, mx, 0.11, -0.04)
  const head = add(new T.CylinderGeometry(0.42, 0.54, 1.72, 16), moaiMat, mx, 0.96, -0.06, -0.06)
  head.scale.set(0.96, 1.0, 0.86)
  add(new T.BoxGeometry(0.88, 0.19, 0.38), moaiMat, mx, 1.44, 0.33, -0.06)
  // Deeply recessed stone eye sockets tucked under the overhanging brow
  for (const sx of [-0.22, 0.22]) {
    add(new T.BoxGeometry(0.24, 0.14, 0.14), moaiShadowMat, mx + sx, 1.26, 0.34, -0.06)
  }
  // Long angular nose bridge, flared nostrils, pursed stone lips, jaw & carved ears
  add(new T.BoxGeometry(0.22, 0.64, 0.28), moaiMat, mx, 1.05, 0.44, -0.14)
  add(new T.BoxGeometry(0.32, 0.12, 0.18), moaiMat, mx, 0.76, 0.44)
  add(new T.BoxGeometry(0.36, 0.08, 0.16), moaiMat, mx, 0.52, 0.42)
  add(new T.BoxGeometry(0.56, 0.2, 0.24), moaiMat, mx, 0.32, 0.38)
  for (const sx of [-0.5, 0.5]) {
    add(new T.BoxGeometry(0.13, 0.6, 0.24), moaiMat, mx + sx, 1.04, -0.06, -0.06)
  }

  mergeStaticMeshes(group)
  return group
}

// A single whole pineapple resting on the sand, deliberately placed well away from the
// stones: grouping a pineapple, a moai and a boulder in one row reads as borrowed
// scenery, while the same props spread across the floor read as what they are.
export function buildPineapple() {
  const group = new T.Group()
  // The group origin sits at the fruit's base, so tilting the group rocks it on the sand.
  group.position.set(PROP_ANCHORS.pineapple.x, FLOOR_Y + 0.2, PROP_ANCHORS.pineapple.z)
  group.rotation.set(0.06, 0.3, -0.16)

  const pineMat = pineappleMaterial()
  const leafMat = new T.MeshStandardMaterial({ color: '#3b9b50', roughness: 0.62 })
  const add = placer(group)

  add(new T.SphereGeometry(0.58, 20, 16), pineMat, 0, 0.72, 0).scale.set(1.0, 1.24, 1.0)
  for (const [count, radius, y, tilt, len, rad, phase] of [
    [6, 0.2, 1.58, -0.58, 0.58, 0.13, 0],
    [4, 0.09, 1.7, -0.22, 0.5, 0.1, 0.4]
  ]) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + phase
      const leaf = add(new T.ConeGeometry(rad, len, 5), leafMat, Math.cos(a) * radius, y, Math.sin(a) * radius)
      // Yaw around the crown first, then splay outward in the turned frame.
      leaf.rotation.order = 'YXZ'
      leaf.rotation.set(0, -a, tilt)
    }
  }

  mergeStaticMeshes(group)
  return group
}
