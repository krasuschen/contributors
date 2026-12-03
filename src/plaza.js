import * as T from 'three'
import { makeFigure, makeVinylMaterial } from './figurine.js'

const plazaCapacity = 126
const shelfCapacity = 12
const shadowSize = 32
const shadowPixels = new Uint8Array(shadowSize * shadowSize * 4)
for (let i = 0; i < shadowSize * shadowSize; i++) {
  const x = (i % shadowSize + 0.5) / shadowSize * 2 - 1
  const y = (Math.floor(i / shadowSize) + 0.5) / shadowSize * 2 - 1
  const opacity = Math.round(255 * Math.max(0, 1 - x * x - y * y) ** 1.7)
  shadowPixels.set([opacity, opacity, opacity, 255], i * 4)
}
const shadowTexture = new T.DataTexture(shadowPixels, shadowSize, shadowSize)
shadowTexture.magFilter = T.LinearFilter
shadowTexture.minFilter = T.LinearFilter
shadowTexture.needsUpdate = true

export function visiblePlazaEntries(entries, focusedLogin) {
  const visible = entries.slice(0, plazaCapacity)
  const focused = entries.find(entry => entry.login === focusedLogin)
  if (focused) {
    const index = visible.indexOf(focused)
    if (index > 0) [visible[0], visible[index]] = [focused, visible[0]]
    if (index === -1) {
      visible.pop()
      visible.unshift(focused)
    }
  }
  return visible
}

export function contactShadow(color, opacity) {
  return new T.MeshBasicMaterial({ color, opacity, alphaMap: shadowTexture, transparent: true, depthWrite: false })
}

function seeded(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function smallGroupSlots(count) {
  const columns = Math.min(4, count)
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / columns)
    const rowLength = Math.min(columns, count - row * columns)
    const x = (i % columns - (rowLength - 1) / 2) * 2.15 + (row % 2 ? 0.6 : 0)
    return { row, x, z: -row * 2.7, scale: 1, rotation: 0.04 }
  }).sort((a, b) => a.row - b.row || Math.abs(a.x) - Math.abs(b.x))
}

export function lightScene(scene, lower = 0xb0b6ee) {
  scene.add(new T.HemisphereLight(0xfff5eb, lower, 1.82))
  const key = new T.DirectionalLight(0xffefe4, 2.5)
  key.position.set(-3.5, 6, 5)
  const fill = new T.DirectionalLight(0xdce7ff, 0.84)
  fill.position.set(4, 2, 5)
  const rim = new T.DirectionalLight(0xb6cdff, 1.6)
  rim.position.set(3, 4.5, -5)
  scene.add(key, fill, rim)
}

export function mountRenderer(node, scene, camera, onSize) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  renderer.domElement.setAttribute('aria-hidden', 'true')
  node.prepend(renderer.domElement)
  const render = () => renderer.render(scene, camera)
  function resize() {
    if (!node.clientWidth || !node.clientHeight) return
    renderer.setSize(node.clientWidth, node.clientHeight, false)
    onSize(node.clientWidth, node.clientHeight)
    render()
  }
  new ResizeObserver(resize).observe(node)
  resize()
  return { renderer, render }
}

function batch(figures) {
  const pool = new Map()
  for (const figure of figures) {
    figure.updateMatrixWorld(true)
    figure.traverse(child => {
      if (!child.isMesh) return
      if (!pool.has(child.geometry)) pool.set(child.geometry, [])
      pool.get(child.geometry).push(child)
    })
  }
  const group = new T.Group()
  const material = makeVinylMaterial(0xffffff)
  for (const [geo, children] of pool) {
    const instanced = new T.InstancedMesh(geo, material, children.length)
    children.forEach((child, index) => {
      instanced.setMatrixAt(index, child.matrixWorld)
      instanced.setColorAt(index, child.material.color)
    })
    group.add(instanced)
  }
  return group
}

export function framePlazaCamera(camera, figureBounds, width, height, bottomInset = 0) {
  const count = figureBounds.length
  const narrow = width < 480
  camera.aspect = width / height
  camera.fov = narrow ? 45 : 39
  if (!count) {
    camera.updateProjectionMatrix()
    return 0
  }

  const target = new T.Vector3()
  if (count <= shelfCapacity) {
    const distance = count === 1 ? (narrow ? 7.5 : 7) : (narrow ? 12.8 : 11.2)
    camera.position.set(count === 1 ? 0.85 : 1.6, count > 4 ? 6.2 : 3.9, distance)
    target.set(0, count === 1 ? 1.65 : 1.35, -Math.floor((count - 1) / 4) * 0.9)
  } else {
    camera.position.set(5.3, 8.2, narrow ? 17.7 : 17.0)
    target.set(0.15, 1.3, Math.max(-3.7, 7 - Math.floor(count / 14) * 1.35))
  }
  camera.lookAt(target)

  const viewRotation = new T.Matrix4().makeRotationFromQuaternion(camera.quaternion.clone().invert())
  const halfFovSlope = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
  const horizontalSlope = halfFovSlope * camera.aspect * 0.90
  const topPadding = height * 0.15
  const bottomPadding = Math.max(topPadding, bottomInset)
  const verticalSlope = halfFovSlope * (1 - (topPadding + bottomPadding) / height)
  const viewBox = new T.Box3()
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity
  let nearestZ = -Infinity, farthestZ = Infinity
  for (const box of figureBounds) {
    const { min, max } = viewBox.copy(box).applyMatrix4(viewRotation)
    // Fit each edge at the box's nearest depth, where the perspective frustum is narrowest.
    left = Math.min(left, min.x - max.z * horizontalSlope)
    right = Math.max(right, max.x + max.z * horizontalSlope)
    bottom = Math.min(bottom, min.y - max.z * verticalSlope)
    top = Math.max(top, max.y + max.z * verticalSlope)
    nearestZ = Math.max(nearestZ, max.z)
    farthestZ = Math.min(farthestZ, min.z)
  }
  const cameraZ = Math.max(
    (nearestZ + farthestZ) / 2 + camera.position.distanceTo(target),
    nearestZ + camera.near,
    (right - left) / (2 * horizontalSlope),
    (top - bottom) / (2 * verticalSlope)
  )
  camera.position.set((left + right) / 2, (bottom + top) / 2, cameraZ).applyQuaternion(camera.quaternion)
  camera.far = Math.max(100, cameraZ - farthestZ + 1)
  camera.setViewOffset(width, height, 0, (bottomPadding - topPadding) / 2, width, height)
  return cameraZ - nearestZ
}

export function createPlaza(node) {
  const scene = new T.Scene()
  scene.fog = new T.Fog(0x4652d2, 18, 56)
  lightScene(scene, 0x8193ee)
  const camera = new T.PerspectiveCamera(41, 1, 0.1, 100)
  const random = seeded(30917)
  const shadowGeo = new T.CircleGeometry(1, 24).rotateX(-Math.PI / 2)
  const shadow = new T.InstancedMesh(shadowGeo, contactShadow(0x1a1b79, 0.51), plazaCapacity)
  shadow.count = 0
  const matrix = new T.Matrix4()
  const slots = Array.from({ length: plazaCapacity }, (_, i) => {
    const row = Math.floor(i / 14)
    const column = i % 14
    const x = (column - 6.5) * 2.34 + (row % 2 ? 1.12 : 0) + (random() - 0.5) * 0.52
    const z = 7.0 - row * 2.70 + (random() - 0.5) * 0.7
    return { row, column, x, z, scale: 0.83 + random() * 0.26, rotation: (random() - 0.43) * 0.84 }
  }).sort((a, b) => a.row - b.row || Math.abs(a.column - 6.5) - Math.abs(b.column - 6.5))
  const crowd = new T.Group()
  const spotlight = new T.Mesh(
    new T.RingGeometry(0.69, 0.87, 48).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xcbd4ff, side: T.DoubleSide })
  )
  spotlight.scale.set(1.12, 1, 0.81)
  spotlight.visible = false
  scene.add(crowd, shadow, spotlight)
  const featuredLabel = node.querySelector('.featured-label')
  let figureBounds = []
  function frame(width, height) {
    const bottomInset = featuredLabel?.offsetHeight ? height - featuredLabel.offsetTop + 8 : 0
    const closestDepth = framePlazaCamera(camera, figureBounds, width, height, bottomInset)
    const fogOffset = Math.max(0, closestDepth - 10)
    scene.fog.near = 18 + fogOffset
    scene.fog.far = 56 + fogOffset
  }
  const { render } = mountRenderer(node, scene, camera, frame)
  return function updateFeatured(entries, focusedLogin) {
    const previous = crowd.children[0]
    if (previous) {
      previous.children.forEach(mesh => mesh.dispose())
      previous.children[0]?.material.dispose()
      crowd.remove(previous)
    }
    spotlight.visible = false
    const focused = entries.find(entry => entry.login === focusedLogin)
    const visible = visiblePlazaEntries(entries, focusedLogin)
    const figureCount = visible.length
    const placements = figureCount <= shelfCapacity ? smallGroupSlots(figureCount) : slots
    const figures = visible.map((entry, index) => {
      const { x, z, scale, rotation } = placements[index]
      const selected = entry === focused
      const model = makeFigure(entry.figure)
      model.position.set(x, 0.02, z)
      model.rotation.y = selected ? 0.10 : rotation
      model.scale.setScalar(scale * (selected && figureCount > 1 ? 1.26 : 1))
      matrix.makeScale(1.16 * scale, 1, 0.84 * scale)
      matrix.setPosition(x, 0.011, z)
      shadow.setMatrixAt(index, matrix)
      if (selected) {
        spotlight.position.set(x, 0.015, z)
        spotlight.visible = true
      }
      return model
    })
    shadow.count = figures.length
    shadow.instanceMatrix.needsUpdate = true
    shadow.computeBoundingSphere()
    if (figures.length) crowd.add(batch(figures))
    figureBounds = figures.map(figure => new T.Box3().setFromObject(figure))
    if (node.clientWidth && node.clientHeight) frame(node.clientWidth, node.clientHeight)
    render()
  }
}
